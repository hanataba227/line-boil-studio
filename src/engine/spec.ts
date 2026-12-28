/**
 * 파라미터 → RenderSpec 변환 (미리보기·출력 공용)
 *
 * 떨림을 계산하는 방식이 두 가지다 (params.calc).
 * - calc 1: strength·scale이 "원본 px" 기준. 그림이 클수록, 블러가 클수록 약해진다.
 *   예전 설정 링크와 내 프리셋이 같은 결과를 내도록 그대로 남겨 둔다.
 * - calc 2: strength·scale이 "짧은 변을 540px로 봤을 때" 기준. 그림 크기와 블러에 상관없이
 *   평균 이동량이 strength/2 (짧은 변 1080px 그림에서 strength px)이다.
 *
 * 렌더 해상도 배율(factor)은 strength에만 곱한다. 노이즈 격자는 원본 기준 캔버스(여백·비율 포함)
 * 크기로 정하므로 미리보기와 출력의 모양이 같다.
 */

import type { CalcVersion, ProcessingParams } from '../types'
import { noiseGridSize } from './displacement'
import { createGaussianKernelBySigma } from './gaussian-blur'
import type { RenderSpec } from './render'
import { canvasLayout, type Placement } from './canvas'
import type { LineMap, Plane } from './linemap'

/** calc 2에서 strength·scale의 기준이 되는 짧은 변(px) */
const REF_SIDE = 540
/** 이보다 작은 그림은 1:1로 보는 경우가 많아, 비율대로 줄이면 떨림이 안 보인다 */
const MIN_SIDE = 360
/** 아주 긴 그림에서 노이즈 텍스처가 기기 한계를 넘지 않게 */
const MAX_GRID = 2048
/** calc 2: 판의 끝에서 이 폭(짧은 변의 비율) 안에서는 끝에 수직인 이동을 0까지 줄인다 */
const EDGE_WIDTH = 0.02

type NoiseParams = Pick<ProcessingParams, 'calc' | 'scale' | 'blurRatio'>

/** 떨림·선·번짐·가장자리의 길이를 재는 자: 원본의 짧은 변(px) */
export function sizeSide(origW: number, origH: number): number {
  return Math.max(MIN_SIDE, Math.min(origW, origH))
}

/** 그림 크기 배율: 기준 540px 대비 원본 */
export function sizeRatio(origW: number, origH: number): number {
  return sizeSide(origW, origH) / REF_SIDE
}

/** 가장자리에서 이동을 줄이는 폭(px). side와 같은 단위 */
export function edgeWidth(calc: CalcVersion, side: number): number {
  return calc === 2 ? EDGE_WIDTH * side : 0
}

/** calc 2의 블러 반경(격자 칸) — 그림 크기와 무관 */
function evenSigma({ scale, blurRatio }: NoiseParams): number {
  return Math.max(((REF_SIDE / scale) * blurRatio) / 6, 0.4 + 5 * blurRatio)
}

/** 블러와 격자 사이 보간으로 줄어드는 만큼 되돌리는 배율. 평균 이동량이 strength/2가 되게 한다 */
export function blurGain(sigma: number): number {
  const k = createGaussianKernelBySigma(sigma)
  let c0 = 0
  let c1 = 0
  for (let i = 0; i < k.length; i++) {
    c0 += k[i] * k[i]
    if (i > 0) c1 += k[i] * k[i - 1]
  }
  // 균등분포의 분산 1/12, 가로·세로 두 방향, 진폭 2 × strength
  return 0.5 / ((2 * Math.sqrt(2 / 12) * (2 * c0 + c1)) / 3)
}

/** 노이즈 필드와 짝이 맞아야 하는 강도 보정. 그림 크기와는 무관하다 */
export function noiseGain(params: NoiseParams): number {
  return params.calc === 2 ? blurGain(evenSigma(params)) : 1
}

/** 그림과 짝이 맞아야 하는 강도 배율 */
export function sizeGain(calc: CalcVersion, origW: number, origH: number): number {
  return calc === 2 ? sizeRatio(origW, origH) : 1
}

/** strength(슬라이더 값) → 원본 px 변위로 바꾸는 배율 */
export function strengthGain(params: NoiseParams, origW: number, origH: number): number {
  return sizeGain(params.calc, origW, origH) * noiseGain(params)
}

export function buildSpec(
  params: ProcessingParams,
  origW: number,
  origH: number,
  factor: number,
): RenderSpec {
  const { boxW, boxH } = canvasLayout(origW, origH, params)
  const base = {
    frameCount: params.frameCount,
    style: params.style,
    strength: params.strength * strengthGain(params, origW, origH) * factor,
    blurRatio: params.blurRatio,
    lineOnly: params.lineOnly,
    lineVer: params.lineVer,
    lineThreshold: 1 - params.lineSensitivity,
    side: sizeSide(origW, origH) * factor,
    edge: edgeWidth(params.calc, sizeSide(origW, origH) * factor),
  }
  if (params.calc !== 2) {
    const grid = noiseGridSize(boxW, boxH, params.scale)
    return { ...base, noiseW: grid.w, noiseH: grid.h }
  }
  const cell = Math.max(params.scale * sizeRatio(origW, origH), Math.max(boxW, boxH) / MAX_GRID)
  // 1e-6: 소수 오차로 한 칸 늘면 난수 배열이 밀려 같은 시드인데 다른 모양이 된다
  const cells = (len: number) => Math.max(2, Math.ceil(len / cell - 1e-6))
  return { ...base, noiseW: cells(boxW), noiseH: cells(boxH), blurSigma: evenSigma(params) }
}

/** 그림에 딸린 지도(선 지도, 고정 마스크)를 배치와 함께 붙인다 */
export function withMaps(spec: RenderSpec, place: Placement, maps: { lines?: LineMap | null; hold?: Plane | null }): RenderSpec {
  const { x, y, w, h } = place
  return { ...spec, place: { x, y, w, h }, lines: maps.lines ?? undefined, hold: maps.hold ?? undefined }
}
