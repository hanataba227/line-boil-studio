/**
 * 출력 크기 계산
 *
 * - 숫자 배율(1, 0.75, 0.5, 0.25): 원본 픽셀 크기 × 배율
 * - 'print300': EXIF DPI가 있으면 같은 인쇄 크기를 300 DPI로 출력하도록 환산
 *   (DPI 정보가 없으면 원본 크기)
 * - 어느 경우든 긴 변이 MAX_OUTPUT_PX를 넘으면 비율 유지하며 축소
 */

import { MAX_OUTPUT_PX } from '../constants/presets'
import type { OutputScale } from '../types'

export const TARGET_DPI = 300

export function calcOutputSize(
  origW: number,
  origH: number,
  dpi: number | null,
  scale: OutputScale,
): { w: number; h: number } {
  let factor: number
  if (scale === 'print300') {
    factor = dpi && dpi > 0 ? TARGET_DPI / dpi : 1
  } else {
    factor = scale
  }

  let w = origW * factor
  let h = origH * factor

  if (w > MAX_OUTPUT_PX || h > MAX_OUTPUT_PX) {
    const ratio = Math.min(MAX_OUTPUT_PX / w, MAX_OUTPUT_PX / h)
    w *= ratio
    h *= ratio
  }

  return { w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) }
}

/** 미리보기용 축소 크기 (긴 변 maxPx 이하, 확대하지 않음) */
export function fitWithin(w: number, h: number, maxPx: number): { w: number; h: number } {
  const ratio = Math.min(1, maxPx / Math.max(w, h))
  return { w: Math.max(1, Math.round(w * ratio)), h: Math.max(1, Math.round(h * ratio)) }
}
