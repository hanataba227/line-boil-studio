/**
 * Worker 클라이언트
 *
 * 작업마다 Worker를 하나 띄우고, 취소(AbortSignal) 시 terminate 한다.
 * Worker를 쓸 수 없는 환경(테스트 등)에서는 같은 작업 코드를 메인 스레드에서 실행한다.
 */

import type { EncodeOptions, JobMessage, JobRequest } from './job'
import type { LineContrast, LineMap } from './linemap'
import type { RenderSpec } from './render'
import workerUrl from './frames.worker.ts?worker&url'

export interface JobOptions {
  /** 0–1 */
  onProgress?: (p: number) => void
  signal?: AbortSignal
}

export class AbortError extends Error {
  constructor() {
    super('취소되었습니다.')
    this.name = 'AbortError'
  }
}

export function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError'
}

const plainWorker = () => new Worker(workerUrl, { type: 'module' })

let sandboxUrl: string | undefined

/**
 * 페이지의 보안 정책(csp.ts)을 물려받는 Worker. 정책은 blob: 주소로 시작한 Worker에만 이어지므로
 * 진짜 코드를 불러오는 한 줄짜리 스크립트로 시작한다. 준비되면 'ready'를 보낸다.
 */
function sandboxedWorker(): Worker {
  sandboxUrl ??= URL.createObjectURL(
    new Blob([`import ${JSON.stringify(new URL(workerUrl, location.href).href)}\npostMessage('ready')`], {
      type: 'text/javascript',
    }),
  )
  return new Worker(sandboxUrl, { type: 'module' })
}

type Done = Extract<JobMessage, { type: 'frames' | 'noise' | 'lines' | 'encoded' }>

function run(req: JobRequest, opts: JobOptions): Promise<Done> {
  const { signal, onProgress } = opts
  if (signal?.aborted) return Promise.reject(new AbortError())

  return new Promise<Done>((resolve, reject) => {
    let finish: () => void = () => {}
    const handle = (msg: JobMessage) => {
      switch (msg.type) {
        case 'progress':
          onProgress?.(msg.done / msg.total)
          break
        case 'error':
          finish()
          reject(new Error(msg.message))
          break
        default:
          finish()
          resolve(msg)
      }
    }

    if (typeof Worker === 'undefined') {
      import('./job').then(({ executeJob }) => {
        if (signal?.aborted) return reject(new AbortError())
        executeJob(req, handle)
      }, reject)
      return
    }

    let worker: Worker
    const onAbort = () => {
      finish()
      reject(new AbortError())
    }
    finish = () => {
      worker.terminate()
      signal?.removeEventListener('abort', onAbort)
    }
    signal?.addEventListener('abort', onAbort)

    const start = (w: Worker, sandboxed: boolean) => {
      worker = w
      let sent = false
      const send = () => {
        sent = true
        w.postMessage(req, 'buffer' in req ? [req.buffer] : 'source' in req.from ? [req.from.source] : [])
      }
      w.onmessage = (e: MessageEvent<JobMessage | 'ready'>) => (e.data === 'ready' ? send() : handle(e.data))
      w.onerror = (e) => {
        if (sandboxed && !sent) {
          // blob: 주소로 시작할 수 없는 브라우저. 만들 수 있는 것이 먼저다
          w.terminate()
          start(plainWorker(), false)
          return
        }
        finish()
        reject(new Error(`WORKER: ${e.message}`))
      }
      if (!sandboxed) send()
    }
    let first: Worker | null = null
    try {
      first = sandboxedWorker()
    } catch {
      // 아래에서 원래 방식으로 시작한다
    }
    start(first ?? plainWorker(), !!first)
  })
}

/** 원본 버퍼는 복사해서 넘기므로 호출자는 src를 계속 쓸 수 있다 */
function base(src: ImageData, spec: RenderSpec, seed: number) {
  return { width: src.width, height: src.height, buffer: src.data.slice().buffer, spec, seed }
}

export async function renderPreviewFrames(
  src: ImageData,
  spec: RenderSpec,
  seed: number,
  opts: JobOptions = {},
): Promise<ImageData[]> {
  const res = await run({ kind: 'frames', ...base(src, spec, seed) }, opts)
  if (res.type !== 'frames') throw new Error('프레임 결과가 없습니다.')
  return res.buffers.map((b) => new ImageData(new Uint8ClampedArray(b), src.width, src.height))
}

/** GPU 미리보기용 노이즈 필드 (프레임별 dx,dy 인터리브) */
export async function renderNoiseFields(
  spec: RenderSpec,
  seed: number,
  opts: JobOptions = {},
): Promise<{ fields: Float32Array[]; w: number; h: number }> {
  const res = await run({ kind: 'noise', width: 0, height: 0, buffer: new ArrayBuffer(0), spec, seed }, opts)
  if (res.type !== 'noise') throw new Error('노이즈 결과가 없습니다.')
  return { fields: res.buffers.map((b) => new Float32Array(b)), w: res.w, h: res.h }
}

/**
 * 선 지도. contrast를 보관해 두면 민감도를 바꿀 때 두 번째 단계만 다시 한다.
 * @param from rasterizeForLines의 결과(버퍼를 넘겨주므로 다시 쓸 수 없다) 또는 전에 받은 contrast
 */
export async function buildLines(
  from: { img: ImageData; side: number } | { contrast: LineContrast },
  sensitivity: number,
  opts: JobOptions = {},
): Promise<{ contrast: LineContrast; map: LineMap }> {
  const req =
    'contrast' in from ? from : { source: from.img.data.buffer as ArrayBuffer, w: from.img.width, h: from.img.height, side: from.side }
  const res = await run({ kind: 'lines', sensitivity, from: req }, opts)
  if (res.type !== 'lines') throw new Error('선 지도 결과가 없습니다.')
  return { contrast: res.contrast, map: res.map }
}

/** @returns eased: 한도(maxBytes)에 맞추려고 색 차이를 줄였는가 */
export async function encodeAnimation(
  src: ImageData,
  spec: RenderSpec,
  seed: number,
  enc: EncodeOptions,
  opts: JobOptions = {},
): Promise<{ blob: Blob; eased: boolean }> {
  const res = await run({ kind: 'encode', ...base(src, spec, seed), ...enc }, opts)
  if (res.type !== 'encoded') throw new Error('인코딩 결과가 없습니다.')
  return { blob: new Blob([res.buffer], { type: res.mime }), eased: res.eased }
}
