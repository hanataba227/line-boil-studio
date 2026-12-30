/**
 * 최종 애니메이션 출력
 *
 * 1. 원본을 출력 캔버스(여백·비율 포함)에 래스터화하고, 필요하면 선 지도를 만든다
 * 2. Worker에서 프레임을 하나씩 렌더 → 즉시 인코딩 (GIF / APNG / MP4)
 */

import type { ExportResult, ImageFile, ProcessingParams } from '../types'
import { PARAM_LIMITS, needsLineMap } from '../constants/presets'
import { byteLimit, findPurpose, fitPurpose, lineTiming, needsClear, speedTag } from '../constants/purposes'
import { isSolid, loadImage, rasterize } from './image'
import { AbortError, encodeAnimation, type JobOptions } from './frame-client'
import type { Plane } from './linemap'
import { lineMapFor } from './lines'
import { buildSpec, withMaps } from './spec'
import { canvasFill, outputPlacement } from './canvas'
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

/** 출력 크기(여백·캔버스 비율 포함) */
export function outputDims(img: ImageFile, params: ProcessingParams, long?: number) {
  const placement = outputPlacement(img, params, long)
  let fullW = placement.width
  let fullH = placement.height
  // H.264는 짝수 크기만 — 홀수면 마지막 행/열을 잘라낸다
  if (params.outputFormat === 'MP4') ({ w: fullW, h: fullH } = evenDims(fullW, fullH))
  return { placement, factor: placement.factor, fullW, fullH }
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

/** 용량을 맞추려고 크기를 줄일 때, 긴 변이 이보다 작아지지는 않는다 */
const MIN_LONG = 480
const MAX_SHRINKS = 3

/** 한도에 맞을 만한 긴 변. 더 줄일 수 없으면 null */
export function shrinkLong(long: number, bytes: number, limit: number): number | null {
  // 용량은 대략 넓이에 비례한다. 다시 만드는 일이 없게 조금 더 줄인다
  const next = Math.max(MIN_LONG, Math.floor(long * Math.sqrt(limit / bytes) * 0.96))
  return next < long ? next : null
}

const EXT = { GIF: 'gif', APNG: 'png', MP4: 'mp4', PNG_SEQ: 'zip', SPRITE: 'png' } as const

export interface ExportOptions extends JobOptions {
  /** 이 그림에 칠해 둔 고정 마스크 */
  hold?: Plane | null
}

/** @param chosen 고른 설정 그대로. 용도의 규격에는 여기서 맞춘다 */
export async function exportAnimation(
  img: ImageFile,
  chosen: ProcessingParams,
  seed: number,
  opts: ExportOptions = {},
): Promise<ExportResult> {
  validateParams(chosen)
  const params = fitPurpose(chosen)
  const limit = byteLimit(params)
  const purpose = findPurpose(params)
  /** 스티커는 크기가 정해져 있어 색만 줄일 수 있다 */
  const shrinkable = limit !== undefined && params.outputScale === 'long1080'
  const sheet = sheetDims(img, params)
  if (params.outputFormat === 'SPRITE' && sheet.tooBig) throw new Error(SPRITE_TOO_BIG)

  const image = await loadImage(img.dataUrl)
  const lines = needsLineMap(params) ? await lineMapFor(img, params.lineSensitivity) : null
  if (opts.signal?.aborted) throw new AbortError()
  // MP4는 투명을 지원하지 않아 흰 배경으로
  const fill = canvasFill(params) ?? (params.outputFormat === 'MP4' ? '#ffffff' : null)

  let progress = 0
  let solid = false as boolean
  const make = async (long?: number) => {
    const { placement, factor, fullW, fullH } = outputDims(img, params, long)
    const src = rasterize(image, placement, fill)
    if (needsClear(purpose)) solid = isSolid(src, placement)
    const spec = withMaps(buildSpec(params, img.width, img.height, factor), placement, { lines, hold: opts.hold })
    // 크기를 줄여 다시 만들 수도 있으면 남은 만큼의 일부만 채운다
    const from = progress
    const share = shrinkable ? (1 - from) * 0.8 : 1
    const encoded = await encodeAnimation(
      src,
      spec,
      seed,
      {
        format: params.outputFormat,
        fps: params.fps,
        transparent: fill === null,
        compact: params.apngCompact,
        name: img.name,
        spriteLayout: params.spriteLayout,
        maxBytes: limit,
        loops: purpose === 'line' ? lineTiming(params.fps).loops : undefined,
        numbered: purpose === 'kakao',
      },
      { signal: opts.signal, onProgress: (p) => opts.onProgress?.((progress = from + share * p)) },
    )
    return { ...encoded, width: fullW, height: fullH }
  }

  let made = await make()
  let shrunk = false
  for (let i = 0; shrinkable && made.blob.size > limit && i < MAX_SHRINKS; i++) {
    const long = shrinkLong(Math.max(made.width, made.height), made.blob.size, limit)
    if (long === null) break
    made = await make(long)
    shrunk = true
  }
  const { blob, eased, width, height } = made
  opts.onProgress?.(1)

  const sprite = params.outputFormat === 'SPRITE'
  return {
    blob,
    filename: resultFilename(img.name, params, timestamp()),
    format: params.outputFormat,
    width: sprite ? sheet.width : width,
    height: sprite ? sheet.height : height,
    ...((eased || shrunk) && { fitted: { eased, ...(shrunk && { size: { width, height } }) } }),
    ...(solid && { solid }),
  }
}

/**
 * 결과 파일 이름
 * - PNG 프레임: 속도를 넣어 편집 툴이나 카카오 도구에서 불러올 때 바로 알 수 있게
 * - 스프라이트: 프레임 수와 열×행을 넣어 다른 툴에서 자를 때 바로 알 수 있게
 */
export function resultFilename(name: string, params: ProcessingParams, stamp: string): string {
  const ext = EXT[params.outputFormat]
  if (params.outputFormat === 'PNG_SEQ') return `lineboil_${name}${speedTag(params)}_${stamp}.${ext}`
  if (params.outputFormat === 'SPRITE') {
    const { cols, rows } = spriteSize(1, 1, params.frameCount, params.spriteLayout)
    return `lineboil_${name}_${params.frameCount}f_${cols}x${rows}_${stamp}.${ext}`
  }
  return `lineboil_${name}_${stamp}.${ext}`
}
