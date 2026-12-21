/**
 * 작업 실행기 — Worker와 인라인 폴백이 같은 코드를 쓴다.
 *
 * 'frames': 미리보기용 프레임 배열 반환 (작은 해상도)
 * 'noise' : GPU 미리보기용 노이즈 필드만 (dx,dy 인터리브)
 * 'encode': 프레임을 하나씩 렌더하자마자 인코딩 (GIF / APNG / MP4) → 결과 바이트만 반환
 */

import { GIFEncoder, applyPalette, quantize, type ColorFormat, type Palette } from 'gifenc'
import { ApngWriter } from './apng'
import { forEachFrame, generateFrames, noiseFrames, type RenderSpec } from './render'

interface JobBase {
  width: number
  height: number
  buffer: ArrayBuffer
  spec: RenderSpec
  seed: number
}

export type JobRequest =
  | (JobBase & { kind: 'frames' })
  | (JobBase & { kind: 'noise' })
  | (JobBase & {
      kind: 'encode'
      format: 'GIF' | 'APNG' | 'MP4'
      fps: number
      transparent: boolean
      /** APNG 256색 모드 */
      compact: boolean
    })

export type JobMessage =
  | { type: 'progress'; done: number; total: number }
  | { type: 'frames'; buffers: ArrayBuffer[] }
  | { type: 'noise'; buffers: ArrayBuffer[]; w: number; h: number }
  | { type: 'encoded'; buffer: ArrayBuffer; mime: string }
  | { type: 'error'; message: string }

const MIME = { GIF: 'image/gif', APNG: 'image/png', MP4: 'video/mp4' } as const

export type Post = (msg: JobMessage, transfer?: Transferable[]) => void

/** GIF 1비트 투명: 알파를 0 또는 255로 */
function thresholdAlpha(d: Uint8ClampedArray): void {
  for (let i = 3; i < d.length; i += 4) {
    if (d[i] < 128) {
      d[i - 3] = d[i - 2] = d[i - 1] = 0
      d[i] = 0
    } else d[i] = 255
  }
}

/** 첫 프레임으로 공용 팔레트를 만든다 (프레임 간 색 깜빡임 방지) */
function buildPalette(data: Uint8ClampedArray, transparent: boolean): { palette: Palette; format: ColorFormat; tIndex: number } {
  if (!transparent) return { palette: quantize(data, 256, { format: 'rgb565' }), format: 'rgb565', tIndex: -1 }
  const palette = quantize(data, 255, { format: 'rgba4444', oneBitAlpha: true })
  let tIndex = palette.findIndex((c) => c[3] === 0)
  if (tIndex < 0) {
    palette.push([0, 0, 0, 0])
    tIndex = palette.length - 1
  }
  return { palette, format: 'rgba4444', tIndex }
}

function encodeGif(req: Extract<JobRequest, { kind: 'encode' }>, src: ImageData, post: Post): Uint8Array {
  const { width: w, height: h, spec, seed, transparent } = req
  const gif = GIFEncoder()
  const delay = Math.round(1000 / req.fps)
  let pal: ReturnType<typeof buildPalette> | null = null

  forEachFrame(src, spec, seed, (frame, i) => {
    if (transparent) thresholdAlpha(frame.data)
    if (!pal) pal = buildPalette(frame.data, transparent)
    const index = applyPalette(frame.data, pal.palette, pal.format)
    gif.writeFrame(index, w, h, {
      palette: i === 0 ? pal.palette : undefined,
      delay,
      repeat: 0,
      transparent: pal.tIndex >= 0,
      transparentIndex: Math.max(0, pal.tIndex),
    })
    post({ type: 'progress', done: i + 1, total: spec.frameCount })
  })
  gif.finish()
  return gif.bytesView()
}

function encodeApng(req: Extract<JobRequest, { kind: 'encode' }>, src: ImageData, post: Post): Uint8Array {
  const { width, height, spec, seed, transparent, compact } = req
  let writer: ApngWriter | null = null
  let palette: Palette | null = null
  const format: ColorFormat = transparent ? 'rgba4444' : 'rgb565'

  forEachFrame(src, spec, seed, (frame, i) => {
    if (compact) {
      if (!palette) palette = quantize(frame.data, 256, { format })
      writer ??= new ApngWriter({ width, height, frameCount: spec.frameCount, delayMs: 1000 / req.fps, palette })
      writer.addFrame(applyPalette(frame.data, palette, format))
    } else {
      writer ??= new ApngWriter({ width, height, frameCount: spec.frameCount, delayMs: 1000 / req.fps })
      writer.addFrame(frame.data)
    }
    post({ type: 'progress', done: i + 1, total: spec.frameCount })
  })
  return writer!.finish()
}

export async function executeJob(req: JobRequest, post: Post): Promise<void> {
  try {
    if (req.kind === 'noise') {
      const buffers: ArrayBuffer[] = []
      for (const f of noiseFrames(req.spec, req.seed)) {
        const rg = new Float32Array(f.w * f.h * 2)
        for (let i = 0; i < f.w * f.h; i++) {
          rg[2 * i] = f.dx[i]
          rg[2 * i + 1] = f.dy[i]
        }
        buffers.push(rg.buffer)
      }
      post({ type: 'noise', buffers, w: req.spec.noiseW, h: req.spec.noiseH }, buffers)
      return
    }
    const src = new ImageData(new Uint8ClampedArray(req.buffer), req.width, req.height)
    if (req.kind === 'frames') {
      const frames = generateFrames(src, req.spec, req.seed, (done, total) =>
        post({ type: 'progress', done, total }),
      )
      const buffers = frames.map((f) => f.data.buffer as ArrayBuffer)
      post({ type: 'frames', buffers }, buffers)
      return
    }
    let bytes: Uint8Array
    if (req.format === 'MP4') {
      // mediabunny는 MP4를 고를 때만 불러온다
      const { encodeMp4 } = await import('./mp4')
      bytes = await encodeMp4(src, req.spec, req.seed, req.fps, (done, total) => post({ type: 'progress', done, total }))
    } else {
      bytes = req.format === 'APNG' ? encodeApng(req, src, post) : encodeGif(req, src, post)
    }
    const buffer = bytes.slice().buffer as ArrayBuffer
    post({ type: 'encoded', buffer, mime: MIME[req.format] }, [buffer])
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) })
  }
}
