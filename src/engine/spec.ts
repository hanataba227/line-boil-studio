/**
 * 파라미터 → RenderSpec 변환 (미리보기·출력 공용)
 *
 * 파라미터의 px 값(strength, scale, padding)은 "원본 이미지 해상도 기준"이다.
 * 렌더 해상도 배율(factor)만큼 strength를 줄이고, 노이즈 격자는 원본(여백 포함) 크기로 정한다.
 */

import type { ProcessingParams } from '../types'
import { noiseGridSize } from './displacement'
import type { RenderSpec } from './render'

export function buildSpec(
  params: ProcessingParams,
  origW: number,
  origH: number,
  factor: number,
): RenderSpec {
  const pad = params.padding
  const grid = noiseGridSize(origW + 2 * pad, origH + 2 * pad, params.scale)
  return {
    frameCount: params.frameCount,
    style: params.style,
    strength: params.strength * factor,
    noiseW: grid.w,
    noiseH: grid.h,
    blurRatio: params.blurRatio,
    lineOnly: params.lineOnly,
    lineThreshold: 1 - params.lineSensitivity,
  }
}

/** 렌더 해상도 기준 여백(px) */
export function scaledPadding(padding: number, factor: number): number {
  return Math.round(padding * factor)
}
