/**
 * 프레임 생성 Web Worker
 *
 * 메인 스레드를 막지 않도록 변위 맵 생성·리매핑(그리고 APNG 인코딩)을 여기서 수행한다.
 */

import UPNG from 'upng-js'
import { generateFrames } from './frames'
import type { FrameJob, WorkerMessage } from './frame-client'

function post(msg: WorkerMessage, transfer: Transferable[] = []) {
  self.postMessage(msg, { transfer })
}

self.onmessage = (e: MessageEvent<FrameJob>) => {
  const job = e.data
  try {
    const src = new ImageData(new Uint8ClampedArray(job.buffer), job.width, job.height)
    const frames = generateFrames(src, job.effect, job.seed, (done, total) =>
      post({ type: 'progress', done, total }),
    )

    if (job.apngFps) {
      const delay = Math.round(1000 / job.apngFps)
      const png = UPNG.encode(
        frames.map((f) => f.data.buffer as ArrayBuffer),
        job.width,
        job.height,
        0,
        frames.map(() => delay),
      )
      post({ type: 'apng', buffer: png }, [png])
    } else {
      const buffers = frames.map((f) => f.data.buffer as ArrayBuffer)
      post({ type: 'frames', buffers }, buffers)
    }
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) })
  }
}
