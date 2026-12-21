/**
 * 프레임 Worker 클라이언트
 *
 * 작업마다 Worker를 하나 띄우고, 취소(AbortSignal) 시 terminate 한다.
 * Worker를 쓸 수 없는 환경(테스트 등)에서는 메인 스레드에서 실행한다.
 */

import { generateFrames, type FrameEffect } from './frames'

export interface FrameJob {
  width: number
  height: number
  buffer: ArrayBuffer
  effect: FrameEffect
  seed: number
  /** 지정하면 프레임 대신 APNG로 인코딩해서 돌려준다 */
  apngFps?: number
}

export type WorkerMessage =
  | { type: 'progress'; done: number; total: number }
  | { type: 'frames'; buffers: ArrayBuffer[] }
  | { type: 'apng'; buffer: ArrayBuffer }
  | { type: 'error'; message: string }

export interface JobOptions {
  /** 0–1 */
  onProgress?: (p: number) => void
  signal?: AbortSignal
}

export type JobResult = { frames: ImageData[] } | { apng: ArrayBuffer }

export class AbortError extends Error {
  constructor() {
    super('취소되었습니다.')
    this.name = 'AbortError'
  }
}

export function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError'
}

function toFrames(buffers: ArrayBuffer[], w: number, h: number): ImageData[] {
  return buffers.map((b) => new ImageData(new Uint8ClampedArray(b), w, h))
}

/** Worker가 없을 때의 폴백 — APNG 인코더는 필요할 때만 불러온다 (메인 번들 경량화) */
async function runInline(job: FrameJob, opts: JobOptions): Promise<JobResult> {
  const src = new ImageData(new Uint8ClampedArray(job.buffer), job.width, job.height)
  const frames = generateFrames(src, job.effect, job.seed, (d, t) => opts.onProgress?.(d / t))
  if (!job.apngFps) return { frames }
  const { default: UPNG } = await import('upng-js')
  const delay = Math.round(1000 / job.apngFps)
  const apng = UPNG.encode(
    frames.map((f) => f.data.buffer as ArrayBuffer),
    job.width,
    job.height,
    0,
    frames.map(() => delay),
  )
  return { apng }
}

/**
 * 프레임 생성 작업 실행
 * @param src 원본 ImageData (복사해서 전달하므로 호출자는 계속 사용 가능)
 */
export function runFrameJob(
  src: ImageData,
  effect: FrameEffect,
  seed: number,
  opts: JobOptions & { apngFps?: number } = {},
): Promise<JobResult> {
  const { signal, onProgress, apngFps } = opts
  if (signal?.aborted) return Promise.reject(new AbortError())

  const job: FrameJob = {
    width: src.width,
    height: src.height,
    buffer: src.data.slice().buffer,
    effect,
    seed,
    apngFps,
  }

  if (typeof Worker === 'undefined') {
    return runInline(job, opts)
  }

  return new Promise<JobResult>((resolve, reject) => {
    const worker = new Worker(new URL('./frames.worker.ts', import.meta.url), { type: 'module' })

    const cleanup = () => {
      worker.terminate()
      signal?.removeEventListener('abort', onAbort)
    }
    const onAbort = () => {
      cleanup()
      reject(new AbortError())
    }
    signal?.addEventListener('abort', onAbort)

    worker.onmessage = (e: MessageEvent<WorkerMessage>) => {
      const msg = e.data
      switch (msg.type) {
        case 'progress':
          onProgress?.(msg.done / msg.total)
          break
        case 'frames':
          cleanup()
          resolve({ frames: toFrames(msg.buffers, job.width, job.height) })
          break
        case 'apng':
          cleanup()
          resolve({ apng: msg.buffer })
          break
        case 'error':
          cleanup()
          reject(new Error(msg.message))
          break
      }
    }
    worker.onerror = (e) => {
      cleanup()
      reject(new Error(`프레임 생성 Worker 오류: ${e.message}`))
    }

    worker.postMessage(job, [job.buffer])
  })
}
