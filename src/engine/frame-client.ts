/**
 * Worker 클라이언트
 *
 * 작업마다 Worker를 하나 띄우고, 취소(AbortSignal) 시 terminate 한다.
 * Worker를 쓸 수 없는 환경(테스트 등)에서는 같은 작업 코드를 메인 스레드에서 실행한다.
 */

import type { EncodeOptions, JobMessage, JobRequest } from './job'
import type { RenderSpec } from './render'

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

type Done = Extract<JobMessage, { type: 'frames' | 'noise' | 'encoded' }>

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

    const worker = new Worker(new URL('./frames.worker.ts', import.meta.url), { type: 'module' })
    const onAbort = () => {
      finish()
      reject(new AbortError())
    }
    finish = () => {
      worker.terminate()
      signal?.removeEventListener('abort', onAbort)
    }
    signal?.addEventListener('abort', onAbort)
    worker.onmessage = (e: MessageEvent<JobMessage>) => handle(e.data)
    worker.onerror = (e) => {
      finish()
      reject(new Error(`Worker 오류: ${e.message}`))
    }
    worker.postMessage(req, [req.buffer])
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

/** 결과 파일과, 화면에 못 보여 주는 결과(ZIP)일 때의 첫 프레임 PNG */
export async function encodeAnimation(
  src: ImageData,
  spec: RenderSpec,
  seed: number,
  enc: EncodeOptions,
  opts: JobOptions = {},
): Promise<{ blob: Blob; preview?: Blob }> {
  const res = await run({ kind: 'encode', ...base(src, spec, seed), ...enc }, opts)
  if (res.type !== 'encoded') throw new Error('인코딩 결과가 없습니다.')
  return {
    blob: new Blob([res.buffer], { type: res.mime }),
    preview: res.preview ? new Blob([res.preview], { type: 'image/png' }) : undefined,
  }
}
