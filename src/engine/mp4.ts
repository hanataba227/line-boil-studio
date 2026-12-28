/**
 * MP4(H.264) 출력 (C7) — WebCodecs + mediabunny, Worker 안에서 실행
 *
 * - H.264는 가로·세로가 짝수여야 해서 홀수면 마지막 행/열을 잘라낸다
 * - 투명은 지원하지 않는다 (호출 측에서 흰 배경으로 래스터화)
 * - 몇 프레임짜리 루프는 영상으로 너무 짧아서, 최소 MP4_MIN_SECONDS가 되도록 루프를 반복한다
 *   (같은 시드라 반복마다 같은 프레임 — 메모리에 쌓지 않고 다시 렌더)
 * - SNS는 23~60fps 영상을 받으므로, 떨림 프레임 하나를 여러 번 이어 넣어 영상 fps만 올린다
 *   (떨리는 속도와 길이는 그대로). 큰 크기에서 높은 fps를 못 쓰는 인코더에서는 단계적으로 낮춘다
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

/** 떨림 프레임 하나를 몇 번 이어 넣을지 — 앞에서부터 인코더가 지원하는 것을 쓴다 */
export function mp4Copies(fps: number): number[] {
  const list = [Math.ceil(30 / fps)] // 30~48fps
  const lower = Math.floor(30 / fps)
  if (lower * fps >= 23) list.push(lower) // 23~30fps
  list.push(1)
  return [...new Set(list)]
}

/** 이 크기에서 인코더가 받아 주는 복제 수 */
async function supportedCopies(width: number, height: number, fps: number): Promise<number> {
  for (const copies of mp4Copies(fps)) {
    if (await canEncodeVideo('avc', { width, height, frameRate: fps * copies, bitrate: QUALITY_HIGH })) return copies
  }
  throw new Error(MP4_UNSUPPORTED)
}

export async function encodeMp4(
  src: ImageData,
  spec: RenderSpec,
  seed: number,
  fps: number,
  onProgress: (done: number, total: number) => void,
): Promise<Uint8Array> {
  const { w: W, h: H } = evenDims(src.width, src.height)
  if (typeof VideoEncoder === 'undefined') throw new Error(MP4_UNSUPPORTED)
  const copies = await supportedCopies(W, H, fps)
  // 트랙 fps와 프레임 시각은 영상 fps 기준이어야 한다 (다르면 시각이 뭉쳐 길이가 0이 된다)
  const videoFps = fps * copies

  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target: new BufferTarget(),
  })
  const source = new VideoSampleSource({ codec: 'avc', bitrate: QUALITY_HIGH })
  output.addVideoTrack(source, { frameRate: videoFps })
  await output.start()

  const loops = mp4Loops(spec.frameCount, fps)
  const total = loops * spec.frameCount
  const dur = 1 / videoFps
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
        timestamp: k * copies * dur,
        duration: dur,
      })
      for (let c = 0; c < copies; c++) {
        const copy = sample.clone()
        copy.setTimestamp((k * copies + c) * dur)
        await source.add(copy)
        copy.close()
      }
      sample.close()
      onProgress(++k, total)
    }
  }
  await output.finalize()
  return new Uint8Array(output.target.buffer!)
}
