/**
 * MP4(H.264) 출력 (C7) — WebCodecs + mediabunny, Worker 안에서 실행
 *
 * - H.264는 가로·세로가 짝수여야 해서 홀수면 마지막 행/열을 잘라낸다
 * - 투명은 지원하지 않는다 (호출 측에서 흰 배경으로 래스터화)
 * - 몇 프레임짜리 루프는 영상으로 너무 짧아서, 최소 MP4_MIN_SECONDS가 되도록 루프를 반복한다
 *   (같은 시드라 반복마다 같은 프레임 — 메모리에 쌓지 않고 다시 렌더)
 */

import {
  BufferTarget,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  VideoSample,
  VideoSampleSource,
  canEncodeVideo,
} from 'mediabunny'
import { noiseFrames, renderFrame, type RenderSpec } from './render'
import { MP4_UNSUPPORTED, evenDims } from './mp4-dims'

export const MP4_MIN_SECONDS = 3

export function mp4Loops(frameCount: number, fps: number): number {
  return Math.max(1, Math.ceil((MP4_MIN_SECONDS * fps) / frameCount))
}


export async function encodeMp4(
  src: ImageData,
  spec: RenderSpec,
  seed: number,
  fps: number,
  onProgress: (done: number, total: number) => void,
): Promise<Uint8Array> {
  const { w: W, h: H } = evenDims(src.width, src.height)
  if (typeof VideoEncoder === 'undefined' || !(await canEncodeVideo('avc', { width: W, height: H }))) {
    throw new Error(MP4_UNSUPPORTED)
  }

  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target: new BufferTarget(),
  })
  const source = new VideoSampleSource({ codec: 'avc', bitrate: QUALITY_HIGH })
  output.addVideoTrack(source, { frameRate: fps })
  await output.start()

  const loops = mp4Loops(spec.frameCount, fps)
  const total = loops * spec.frameCount
  const dur = 1 / fps
  const out = new ImageData(src.width, src.height)
  const rowBytes = W * 4
  const srcRow = src.width * 4
  let k = 0
  for (let loop = 0; loop < loops; loop++) {
    for (const field of noiseFrames(spec, seed)) {
      renderFrame(src, field, spec, out)
      let data: Uint8ClampedArray
      if (W === src.width && H === src.height) {
        data = out.data.slice()
      } else {
        data = new Uint8ClampedArray(W * H * 4)
        for (let y = 0; y < H; y++) data.set(out.data.subarray(y * srcRow, y * srcRow + rowBytes), y * rowBytes)
      }
      const sample = new VideoSample(data, {
        format: 'RGBA',
        codedWidth: W,
        codedHeight: H,
        timestamp: k * dur,
        duration: dur,
      })
      await source.add(sample)
      sample.close()
      onProgress(++k, total)
    }
  }
  await output.finalize()
  return new Uint8Array(output.target.buffer!)
}
