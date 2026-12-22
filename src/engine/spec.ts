/**
 * 파라미터 → RenderSpec 변환 (미리보기·출력 공용)
 *
 * 파라미터의 px 값(strength, scale, padding)은 "원본 이미지 해상도 기준"이다.
 * 렌더 해상도 배율(factor)만큼 strength를 줄이고, 노이즈 격자는 원본 기준 캔버스(여백·비율 포함) 크기로 정한다.
 */

import type { ProcessingParams } from '../types'
import { noiseGridSize } from './displacement'
import type { RenderSpec } from './render'
import { canvasLayout } from './canvas'

export function buildSpec(
  params: ProcessingParams,
  origW: number,
  origH: number,
  factor: number,
): RenderSpec {
  const { boxW, boxH } = canvasLayout(origW, origH, params)
  const grid = noiseGridSize(boxW, boxH, params.scale)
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
