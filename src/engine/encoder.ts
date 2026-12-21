/**
 * 최종 애니메이션 출력
 *
 * 1. 원본을 출력 크기(+여백)로 래스터화
 * 2. Worker에서 프레임을 하나씩 렌더 → 즉시 인코딩 (GIF / APNG / MP4)
 */

import type { GIFResult, ImageFile, ProcessingParams } from '../types'
import { PARAM_LIMITS } from '../constants/presets'
import { calcOutputSize } from '../utils/dpi'
import { loadImage, rasterize } from './image'
import { AbortError, encodeAnimation, type JobOptions } from './frame-client'
import { buildSpec, scaledPadding } from './spec'
import { evenDims } from './mp4-dims'
import { spriteSize } from './sprite'

/** 스프라이트 시트가 한계를 넘을 때 — UI에서 안내 문구로 바꾼다 */
export const SPRITE_TOO_BIG = 'SPRITE_TOO_BIG'

export function validateParams(p: ProcessingParams): void {
  for (const key of Object.keys(PARAM_LIMITS) as (keyof typeof PARAM_LIMITS)[]) {
    const { min, max } = PARAM_LIMITS[key]
    const v = p[key]
    if (!(v >= min && v <= max)) {
      throw new Error(`${key}(${v})는 ${min}–${max} 범위여야 합니다.`)
    }
  }
}

/** yyyyMMdd_HHmmss */
export function timestamp(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  )
}

/** 출력 크기(여백 포함) */
export function outputDims(img: ImageFile, params: ProcessingParams) {
  const { w, h } = calcOutputSize(img.width, img.height, img.dpi, params.outputScale)
  const factor = w / img.width
  const pad = scaledPadding(params.padding, factor)
  let fullW = w + 2 * pad
  let fullH = h + 2 * pad
  // H.264는 짝수 크기만 — 홀수면 마지막 행/열을 잘라낸다
  if (params.outputFormat === 'MP4') ({ w: fullW, h: fullH } = evenDims(fullW, fullH))
  return { w, h, pad, factor, fullW, fullH }
}

/** 스프라이트 시트 크기 (스프라이트가 아니어도 계산은 한다) */
export function sheetDims(img: ImageFile, params: ProcessingParams) {
  const { fullW, fullH } = outputDims(img, params)
  return spriteSize(fullW, fullH, params.frameCount, params.spriteLayout)
}

/**
 * 생성 중 예상 최대 메모리(바이트)
 * 래스터화 캔버스 + ImageData 사본들 + 출력 버퍼 + 인코딩 결과 여유분 ≈ RGBA 6장
 * 스프라이트는 여기에 시트 버퍼 + 필터링 버퍼 + 압축 결과 ≈ 시트 RGBA 2.5장
 */
export function estimateMemory(img: ImageFile, params: ProcessingParams): number {
  const { fullW, fullH } = outputDims(img, params)
  const base = fullW * fullH * 4 * 6
  if (params.outputFormat !== 'SPRITE') return base
  const sheet = sheetDims(img, params)
  return base + sheet.width * sheet.height * 4 * 2.5
}

const EXT = { GIF: 'gif', APNG: 'png', MP4: 'mp4', PNG_SEQ: 'zip', SPRITE: 'png' } as const

/** 결과의 objectURL을 모두 해제 */
export function revokeResult(r: GIFResult): void {
  URL.revokeObjectURL(r.objectUrl)
  if (r.previewUrl) URL.revokeObjectURL(r.previewUrl)
}

export async function exportAnimation(
  img: ImageFile,
  params: ProcessingParams,
  seed: number,
  opts: JobOptions = {},
): Promise<GIFResult> {
  validateParams(params)
  const { w, h, pad, factor, fullW, fullH } = outputDims(img, params)
  const sheet = sheetDims(img, params)
  if (params.outputFormat === 'SPRITE' && sheet.tooBig) throw new Error(SPRITE_TOO_BIG)

  const image = await loadImage(img.dataUrl)
  if (opts.signal?.aborted) throw new AbortError()
  const mp4 = params.outputFormat === 'MP4'
  // MP4는 투명을 지원하지 않아 흰 배경으로
  const background = mp4 ? 'white' : params.background
  const src = rasterize(image, w, h, background, pad)
  const spec = buildSpec(params, img.width, img.height, factor)

  const { blob, preview } = await encodeAnimation(
    src,
    spec,
    seed,
    {
      format: params.outputFormat,
      fps: params.fps,
      transparent: background === 'transparent',
      compact: params.apngCompact,
      name: img.name,
      spriteLayout: params.spriteLayout,
    },
    opts,
  )
  opts.onProgress?.(1)

  const sprite = params.outputFormat === 'SPRITE'
  return {
    blob,
    objectUrl: URL.createObjectURL(blob),
    previewUrl: preview ? URL.createObjectURL(preview) : undefined,
    filename: resultFilename(img.name, params, timestamp()),
    format: params.outputFormat,
    width: sprite ? sheet.width : fullW,
    height: sprite ? sheet.height : fullH,
  }
}

/**
 * 결과 파일 이름
 * - PNG 프레임: fps를 넣어 편집 툴에서 이미지 시퀀스로 불러올 때 바로 알 수 있게
 * - 스프라이트: 프레임 수와 열×행을 넣어 다른 툴에서 자를 때 바로 알 수 있게
 */
export function resultFilename(name: string, params: ProcessingParams, stamp: string): string {
  const ext = EXT[params.outputFormat]
  if (params.outputFormat === 'PNG_SEQ') return `lineboil_${name}_${params.fps}fps_${stamp}.${ext}`
  if (params.outputFormat === 'SPRITE') {
    const { cols, rows } = spriteSize(1, 1, params.frameCount, params.spriteLayout)
    return `lineboil_${name}_${params.frameCount}f_${cols}x${rows}_${stamp}.${ext}`
  }
  return `lineboil_${name}_${stamp}.${ext}`
}
