/**
 * 출력 크기 계산
 *
 * - 숫자 배율(1, 0.75, 0.5, 0.25): 원본 픽셀 크기 × 배율
 * - 'long1080': 긴 변이 1080px보다 크면 줄인다 (작은 그림은 키우지 않는다)
 * - 'print300': EXIF DPI가 있으면 같은 인쇄 크기를 300 DPI로 출력하도록 환산
 *   (DPI 정보가 없으면 원본 크기)
 * - 'line', 'discord', 'kakao': 스티커 크기에 꼭 맞춘다 (작은 그림은 키운다)
 * - 어느 경우든 긴 변이 MAX_OUTPUT_PX를 넘으면 비율 유지하며 축소
 */

import { MAX_OUTPUT_PX } from '../constants/presets'
import type { OutputScale, StickerScale } from '../types'

export const TARGET_DPI = 300
export const LONG_PX = 1080

/**
 * 스티커가 들어갈 크기 (px). 2026-12-30 공식 안내에서 확인
 * LINE은 이 안에 들어가고 한 변이 270 이상이면 된다. 꽉 채우면 늘 맞는다. Discord와 카카오는 꼭 이 크기여야 한다
 */
export const STICKER_BOX: Record<StickerScale, { w: number; h: number }> = {
  line: { w: 320, h: 270 },
  discord: { w: 320, h: 320 },
  kakao: { w: 360, h: 360 },
}
export const isSticker = (s: OutputScale): s is StickerScale => typeof s === 'string' && s in STICKER_BOX

/** 그림을 스티커 크기에 꽉 채우는 배율 */
export const stickerFactor = (w: number, h: number, scale: StickerScale) =>
  Math.min(STICKER_BOX[scale].w / w, STICKER_BOX[scale].h / h)

export type ScaleOption = Exclude<OutputScale, StickerScale>

/** 화면에 나오는 순서. 스티커 크기는 용도로만 고른다 */
export const OUTPUT_SCALES: readonly ScaleOption[] = [1, 'long1080', 0.75, 0.5, 0.25, 'print300']

/** 링크와 크기 선택 상자의 글자 → 값 (모르는 글자면 null) */
export function parseScale(text: string | null): OutputScale | null {
  const all: OutputScale[] = [...OUTPUT_SCALES, ...(Object.keys(STICKER_BOX) as StickerScale[])]
  return all.find((s) => String(s) === text) ?? null
}

export function calcOutputSize(
  origW: number,
  origH: number,
  dpi: number | null,
  scale: OutputScale,
): { w: number; h: number } {
  let factor: number
  if (scale === 'print300') {
    factor = dpi && dpi > 0 ? TARGET_DPI / dpi : 1
  } else if (scale === 'long1080') {
    factor = Math.min(1, LONG_PX / Math.max(origW, origH))
  } else if (isSticker(scale)) {
    factor = stickerFactor(origW, origH, scale)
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
