/**
 * 작업 실행기 — Worker와 인라인 폴백이 같은 코드를 쓴다.
 *
 * 'frames': 미리보기용 프레임 배열 반환 (작은 해상도)
 * 'noise' : GPU 미리보기용 노이즈 필드만 (dx,dy 인터리브)
 * 'lines' : 선 지도 (lineVer 2의 "선만 떨기")
 * 'encode': 프레임을 하나씩 렌더하자마자 인코딩 → 결과 바이트만 반환
 *   GIF / APNG / MP4: 애니메이션 한 파일
 *   PNG_SEQ: 프레임마다 PNG + frames.json → 무압축 ZIP (첫 프레임 PNG를 미리보기로 따로 보냄)
 *   SPRITE: 모든 프레임을 한 장의 PNG 시트로
 */

import { GIFEncoder, quantize, type Palette } from 'gifenc'
import { zipSync } from 'fflate'
import type { OutputFormat, SpriteLayout } from '../types'
import { ApngWriter, encodePng } from './apng'
import { colorMapper } from './color-map'
import { lineContrast, lineMap, type LineContrast, type LineMap } from './linemap'
import { easeGif } from './gif'
import { forEachFrame, generateFrames, noiseFrames, type RenderSpec } from './render'
import { blitFrame, spriteSize } from './sprite'

interface JobBase {
  width: number
  height: number
  buffer: ArrayBuffer
  spec: RenderSpec
  seed: number
}

/** 선 지도 만들기. 그림이 바뀌면 source, 민감도만 바뀌면 전에 받은 contrast를 넘긴다 */
export interface LinesJob {
  kind: 'lines'
  sensitivity: number
  from: { source: ArrayBuffer; w: number; h: number; side: number } | { contrast: LineContrast }
}

export type JobRequest =
  | LinesJob
  | (JobBase & { kind: 'frames' })
  | (JobBase & { kind: 'noise' })
  | (JobBase & EncodeOptions & { kind: 'encode' })

export interface EncodeOptions {
  format: OutputFormat
  fps: number
  transparent: boolean
  /** APNG 256색 모드 */
  compact: boolean
  /** GIF가 이보다 크면 눈에 띄지 않는 색 차이를 줄인다 */
  maxBytes?: number
  /** PNG 프레임 파일 이름 앞부분 */
  name: string
  spriteLayout: SpriteLayout
}

export type JobMessage =
  | { type: 'progress'; done: number; total: number }
  | { type: 'frames'; buffers: ArrayBuffer[] }
  | { type: 'noise'; buffers: ArrayBuffer[]; w: number; h: number }
  | { type: 'lines'; contrast: LineContrast; map: LineMap }
  | { type: 'encoded'; buffer: ArrayBuffer; mime: string; eased: boolean }
  | { type: 'error'; message: string }

const MIME = { GIF: 'image/gif', APNG: 'image/png', MP4: 'video/mp4', PNG_SEQ: 'application/zip', SPRITE: 'image/png' } as const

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
function buildPalette(data: Uint8ClampedArray, transparent: boolean): { palette: Palette; tIndex: number } {
  if (!transparent) return { palette: quantize(data, 256, { format: 'rgb565' }), tIndex: -1 }
  const palette = quantize(data, 255, { format: 'rgba4444', oneBitAlpha: true })
  let tIndex = palette.findIndex((c) => c[3] === 0)
  if (tIndex < 0) {
    palette.push([0, 0, 0, 0])
    tIndex = palette.length - 1
  }
  return { palette, tIndex }
}

function encodeGif(req: Extract<JobRequest, { kind: 'encode' }>, src: ImageData, post: Post) {
  const { width: w, height: h, spec, seed, transparent, maxBytes } = req
  const gif = GIFEncoder()
  const delay = Math.round(1000 / req.fps)
  let pal: (ReturnType<typeof buildPalette> & { map: ReturnType<typeof colorMapper> }) | null = null
  // 줄일 때 쓰려고 모아 둔다. 투명 배경은 투명한 색을 이미 다른 뜻으로 쓰고 있어 줄일 수 없다
  const kept: Uint8Array[] | null = maxBytes && !transparent ? [] : null

  forEachFrame(src, spec, seed, (frame, i) => {
    if (transparent) thresholdAlpha(frame.data)
    if (!pal) {
      const p = buildPalette(frame.data, transparent)
      pal = { ...p, map: colorMapper(frame.data, p.palette, transparent) }
    }
    const index = pal.map(frame.data)
    kept?.push(index.slice())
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
  const bytes = gif.bytesView()
  if (!kept || !maxBytes) return { bytes, eased: false }
  const { palette } = pal!
  return easeGif({ width: w, height: h, delay, palette, frames: kept }, bytes, maxBytes)
}

function encodeApng(req: Extract<JobRequest, { kind: 'encode' }>, src: ImageData, post: Post): Uint8Array {
  const { width, height, spec, seed, transparent, compact } = req
  let writer: ApngWriter | null = null
  let map: ReturnType<typeof colorMapper> | null = null

  forEachFrame(src, spec, seed, (frame, i) => {
    if (compact) {
      if (!writer || !map) {
        const palette = quantize(frame.data, 256, { format: transparent ? 'rgba4444' : 'rgb565' })
        writer = new ApngWriter({ width, height, frameCount: spec.frameCount, delayMs: 1000 / req.fps, palette })
        map = colorMapper(frame.data, palette, transparent)
      }
      writer.addFrame(map(frame.data))
    } else {
      writer ??= new ApngWriter({ width, height, frameCount: spec.frameCount, delayMs: 1000 / req.fps })
      writer.addFrame(frame.data)
    }
    post({ type: 'progress', done: i + 1, total: spec.frameCount })
  })
  return writer!.finish()
}

/** 프레임 번호 → 001, 002 … */
export const frameFileName = (name: string, i: number) => `${name}_${String(i + 1).padStart(3, '0')}.png`

function encodePngSequence(req: Extract<JobRequest, { kind: 'encode' }>, src: ImageData, post: Post): Uint8Array {
  const { width, height, spec, seed, fps, name } = req
  const files: Record<string, Uint8Array> = {}
  forEachFrame(src, spec, seed, (frame, i) => {
    files[frameFileName(name, i)] = encodePng(frame.data, width, height)
    post({ type: 'progress', done: i + 1, total: spec.frameCount })
  })
  const info = { fps, frameCount: spec.frameCount, width, height, loop: true }
  files['frames.json'] = new TextEncoder().encode(JSON.stringify(info, null, 2) + '\n')
  // PNG는 이미 압축돼 있으므로 ZIP은 무압축
  return zipSync(files, { level: 0 })
}

function encodeSprite(req: Extract<JobRequest, { kind: 'encode' }>, src: ImageData, post: Post): Uint8Array {
  const { width, height, spec, seed, transparent, spriteLayout } = req
  const size = spriteSize(width, height, spec.frameCount, spriteLayout)
  if (size.tooBig) throw new Error('SPRITE_TOO_BIG')
  const sheet = new Uint8ClampedArray(size.width * size.height * 4)
  if (!transparent) sheet.fill(255) // 남는 칸은 흰 배경
  forEachFrame(src, spec, seed, (frame, i) => {
    blitFrame(sheet, size.width, frame.data, width, height, i, size.cols)
    post({ type: 'progress', done: i + 1, total: spec.frameCount + 1 })
  })
  const png = encodePng(sheet, size.width, size.height)
  post({ type: 'progress', done: spec.frameCount + 1, total: spec.frameCount + 1 })
  return png
}

export async function executeJob(req: JobRequest, post: Post): Promise<void> {
  try {
    if (req.kind === 'lines') {
      const { from } = req
      const contrast =
        'contrast' in from
          ? from.contrast
          : lineContrast(new ImageData(new Uint8ClampedArray(from.source), from.w, from.h), from.side)
      const map = lineMap(contrast, req.sensitivity)
      post({ type: 'lines', contrast, map }, [contrast.data.buffer as ArrayBuffer, map.data.buffer as ArrayBuffer])
      return
    }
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
    let eased = false
    if (req.format === 'MP4') {
      // mediabunny는 MP4를 고를 때만 불러온다
      const { encodeMp4 } = await import('./mp4')
      bytes = await encodeMp4(src, req.spec, req.seed, req.fps, (done, total) => post({ type: 'progress', done, total }))
    } else if (req.format === 'PNG_SEQ') {
      bytes = encodePngSequence(req, src, post)
    } else if (req.format === 'SPRITE') {
      bytes = encodeSprite(req, src, post)
    } else if (req.format === 'APNG') {
      bytes = encodeApng(req, src, post)
    } else {
      ;({ bytes, eased } = encodeGif(req, src, post))
    }
    const buffer = bytes.slice().buffer as ArrayBuffer
    post({ type: 'encoded', buffer, mime: MIME[req.format], eased }, [buffer])
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) })
  }
}
