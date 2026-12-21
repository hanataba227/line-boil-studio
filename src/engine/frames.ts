/**
 * 프레임 생성 (순수 함수 — Web Worker와 메인 스레드 양쪽에서 사용)
 *
 * 시드 하나로 모든 프레임의 노이즈를 결정한다. 같은 시드·파라미터 → 같은 프레임.
 */

import type { EffectParams } from '../types'
import { generateDisplacementMap } from './displacement'
import { remapFrame } from './remap'
import { mulberry32 } from './rng'

export type FrameEffect = Pick<EffectParams, 'frameCount' | 'strength' | 'scale' | 'blurRatio'>

/**
 * 해상도 배율에 맞게 픽셀 단위 파라미터(scale, strength)를 조정한다.
 * 축소 미리보기에서도 노이즈 격자 수가 같아져, 최종 출력과 같은 모양이 된다.
 */
export function scaleEffect<T extends FrameEffect>(effect: T, factor: number): T {
  return { ...effect, scale: effect.scale * factor, strength: effect.strength * factor }
}

function hasTransparency(data: Uint8ClampedArray): boolean {
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 255) return true
  }
  return false
}

/** 알파 premultiply (투명 영역의 검은색이 가장자리로 번지는 것 방지) */
function premultiply(src: ImageData): ImageData {
  const out = new ImageData(new Uint8ClampedArray(src.data), src.width, src.height)
  const d = out.data
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255
    d[i] *= a
    d[i + 1] *= a
    d[i + 2] *= a
  }
  return out
}

function unpremultiply(img: ImageData): void {
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]
    if (a > 0 && a < 255) {
      const k = 255 / a
      d[i] = d[i] * k
      d[i + 1] = d[i + 1] * k
      d[i + 2] = d[i + 2] * k
    }
  }
}

export function generateFrames(
  src: ImageData,
  effect: FrameEffect,
  seed: number,
  onFrame?: (done: number, total: number) => void,
): ImageData[] {
  const { width: w, height: h } = src
  const rand = mulberry32(seed)
  const alpha = hasTransparency(src.data)
  const input = alpha ? premultiply(src) : src

  const frames: ImageData[] = []
  for (let f = 0; f < effect.frameCount; f++) {
    const { dx, dy } = generateDisplacementMap(w, h, effect.scale, effect.strength, effect.blurRatio, rand)
    const out = remapFrame(input, dx, dy)
    if (alpha) unpremultiply(out)
    frames.push(out)
    onFrame?.(f + 1, effect.frameCount)
  }
  return frames
}
