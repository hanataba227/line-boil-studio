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

/**
 * 생성 중 예상 최대 메모리(바이트)
 * 래스터화 캔버스 + ImageData 사본들 + 출력 버퍼 + 인코딩 결과 여유분 ≈ RGBA 6장
 */
export function estimateMemory(img: ImageFile, params: ProcessingParams): number {
  const { fullW, fullH } = outputDims(img, params)
  return fullW * fullH * 4 * 6
}

const EXT = { GIF: 'gif', APNG: 'png', MP4: 'mp4' } as const

export async function exportAnimation(
  img: ImageFile,
  params: ProcessingParams,
  seed: number,
  opts: JobOptions = {},
): Promise<GIFResult> {
  validateParams(params)
  const { w, h, pad, factor, fullW, fullH } = outputDims(img, params)

  const image = await loadImage(img.dataUrl)
  if (opts.signal?.aborted) throw new AbortError()
  const mp4 = params.outputFormat === 'MP4'
  // MP4는 투명을 지원하지 않아 흰 배경으로
  const background = mp4 ? 'white' : params.background
  const src = rasterize(image, w, h, background, pad)
  const spec = buildSpec(params, img.width, img.height, factor)

  const blob = await encodeAnimation(
    src,
    spec,
    seed,
    {
      format: params.outputFormat,
      fps: params.fps,
      transparent: background === 'transparent',
      compact: params.apngCompact,
    },
    opts,
  )
  opts.onProgress?.(1)

  return {
    blob,
    objectUrl: URL.createObjectURL(blob),
    filename: `lineboil_${img.name}_${timestamp()}.${EXT[params.outputFormat]}`,
    format: params.outputFormat,
    width: fullW,
    height: fullH,
  }
}
