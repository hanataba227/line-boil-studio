/**
 * 캔버스 배치 — 그림을 어떤 크기의 판 어디에 놓을지 (미리보기·변형 보기·출력 공용)
 *
 * 배치는 먼저 "원본 이미지 px" 기준으로 정하고(canvasLayout), 렌더 해상도는 배율만 곱한다.
 * 그래서 해상도가 달라도 그림 위치와 떨림 패턴이 같다.
 */

import type { CanvasRatio, ImageFile, ProcessingParams, StickerScale } from '../types'
import { LONG_PX, calcOutputSize, fitWithin, isSticker, stickerFactor } from '../utils/dpi'

type FixedRatio = Exclude<CanvasRatio, 'original'>

/** SNS 권장 크기(px). 비율 자체도 이 값에서 구한다 */
export const SNS_SIZES: Record<FixedRatio, { w: number; h: number }> = {
  '1:1': { w: 1080, h: 1080 },
  '4:5': { w: 1080, h: 1350 },
  '3:4': { w: 1080, h: 1440 },
  '9:16': { w: 1080, h: 1920 },
  '16:9': { w: 1920, h: 1080 },
}

export const CANVAS_RATIOS: readonly CanvasRatio[] = ['original', '1:1', '4:5', '3:4', '9:16', '16:9']

type LayoutParams = Pick<ProcessingParams, 'canvasRatio' | 'canvasFit' | 'padding'>
type FillParams = Pick<ProcessingParams, 'background' | 'backgroundColor'>
export type CanvasParams = LayoutParams & FillParams

/** 원본 px 기준 판 크기와 그림 왼쪽 위 위치 (자르기면 x·y가 음수) */
export interface CanvasLayout {
  boxW: number
  boxH: number
  x: number
  y: number
}

export function canvasLayout(imgW: number, imgH: number, p: LayoutParams): CanvasLayout {
  const crop = p.canvasRatio !== 'original' && p.canvasFit === 'crop'
  const pad = crop ? 0 : p.padding
  const innerW = imgW + 2 * pad
  const innerH = imgH + 2 * pad
  if (p.canvasRatio === 'original') return { boxW: innerW, boxH: innerH, x: pad, y: pad }

  const s = SNS_SIZES[p.canvasRatio]
  const ratio = s.w / s.h
  const wider = innerW / innerH > ratio
  // 여백 채우기: 그림을 다 담는 가장 작은 판 / 자르기: 그림 안에 들어가는 가장 큰 판
  const keepWidth = crop ? !wider : wider
  const boxW = keepWidth ? innerW : innerH * ratio
  const boxH = keepWidth ? innerW / ratio : innerH
  return { boxW, boxH, x: (boxW - imgW) / 2, y: (boxH - imgH) / 2 }
}

/** 렌더 해상도 기준 배치: 판 width×height, 그림은 (x, y)에 w×h */
export interface Placement {
  width: number
  height: number
  x: number
  y: number
  w: number
  h: number
  /** 렌더 px ÷ 원본 px */
  factor: number
}

function placeOriginal(imgW: number, w: number, h: number, padding: number): Placement {
  const factor = w / imgW
  const pad = Math.round(padding * factor)
  return { width: w + 2 * pad, height: h + 2 * pad, x: pad, y: pad, w, h, factor }
}

function placeOnBox(
  imgW: number,
  imgH: number,
  { boxW, boxH }: CanvasLayout,
  width: number,
  height: number,
  crop: boolean,
): Placement {
  // 판의 한 변은 그림에 맞춘 정수, 다른 변은 비율로 구한 소수다. 정수 쪽으로 배율을 구해야
  // 100%에서 그림이 반올림 오차로 다시 샘플링(흐려짐)되지 않는다
  const factor = Number.isInteger(boxW) ? width / boxW : height / boxH
  let w = Math.max(1, Math.round(imgW * factor))
  let h = Math.max(1, Math.round(imgH * factor))
  if (crop) {
    // 반올림 때문에 가장자리에 빈 줄이 생기지 않게
    w = Math.max(width, w)
    h = Math.max(height, h)
  } else {
    w = Math.min(width, w)
    h = Math.min(height, h)
  }
  return { width, height, x: Math.floor((width - w) / 2), y: Math.floor((height - h) / 2), w, h, factor }
}

/** 원본 비율에서 여백까지 합친 긴 변이 long을 넘지 않게 (올릴 수 있는 크기가 정해진 곳에 쓴다) */
function placeLong(imgW: number, imgH: number, padding: number, long: number): Placement {
  const factor = Math.min(1, long / (Math.max(imgW, imgH) + 2 * padding))
  const pad = Math.round(padding * factor)
  const side = (v: number) => Math.max(1, Math.min(long - 2 * pad, Math.round(v * factor)))
  const w = side(imgW)
  const h = side(imgH)
  return { width: w + 2 * pad, height: h + 2 * pad, x: pad, y: pad, w, h, factor }
}

/** 여백까지 합쳐 스티커 크기에 꽉 채운다. 어디서 줄여도 흐려지지 않게 짝수로 맞춘다 */
function placeSticker(imgW: number, imgH: number, padding: number, scale: StickerScale): Placement {
  const boxW = imgW + 2 * padding
  const boxH = imgH + 2 * padding
  const factor = stickerFactor(boxW, boxH, scale)
  const even = (v: number) => Math.max(2, 2 * Math.round((v * factor) / 2))
  const width = even(boxW)
  const height = even(boxH)
  const inner = (side: number, img: number) => Math.max(1, Math.min(side, Math.round(img * factor)))
  const w = padding ? inner(width, imgW) : width
  const h = padding ? inner(height, imgH) : height
  return { width, height, x: Math.floor((width - w) / 2), y: Math.floor((height - h) / 2), w, h, factor }
}

/**
 * 최종 출력 배치
 * @param long 용량을 맞추려고 더 줄일 때의 긴 변 (outputScale이 long1080일 때만)
 */
export function outputPlacement(img: ImageFile, p: ProcessingParams, long = LONG_PX): Placement {
  if (p.canvasRatio === 'original') {
    if (p.outputScale === 'long1080') return placeLong(img.width, img.height, p.padding, long)
    if (isSticker(p.outputScale)) return placeSticker(img.width, img.height, p.padding, p.outputScale)
    const { w, h } = calcOutputSize(img.width, img.height, img.dpi, p.outputScale)
    return placeOriginal(img.width, w, h, p.padding)
  }
  const layout = canvasLayout(img.width, img.height, p)
  const size =
    p.canvasSize === 'sns' ? SNS_SIZES[p.canvasRatio] : calcOutputSize(layout.boxW, layout.boxH, img.dpi, p.outputScale)
  return placeOnBox(img.width, img.height, layout, size.w, size.h, p.canvasFit === 'crop')
}

/** 미리보기 배치 (긴 변 maxPx 이하, 확대하지 않음) */
export function previewPlacement(imgW: number, imgH: number, p: LayoutParams, maxPx: number): Placement {
  if (p.canvasRatio === 'original') {
    const { w, h } = fitWithin(imgW, imgH, maxPx)
    return placeOriginal(imgW, w, h, p.padding)
  }
  const layout = canvasLayout(imgW, imgH, p)
  const { w, h } = fitWithin(layout.boxW, layout.boxH, maxPx)
  return placeOnBox(imgW, imgH, layout, w, h, p.canvasFit === 'crop')
}

/** 바탕색 (투명이면 null) */
export function canvasFill(p: FillParams): string | null {
  if (p.background === 'transparent') return null
  return p.background === 'color' ? p.backgroundColor : '#ffffff'
}

/** 래스터 결과가 달라지는 값만 모은 키 — 같으면 준비한 원본을 다시 쓴다 */
export function canvasKey(p: CanvasParams): string {
  const crop = p.canvasRatio !== 'original' && p.canvasFit === 'crop'
  return [p.canvasRatio, crop ? 'crop' : `pad${p.padding}`, canvasFill(p) ?? 'none'].join('|')
}
