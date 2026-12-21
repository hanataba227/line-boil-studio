/**
 * 노이즈 필드 생성
 *
 * 저해상도 격자에 랜덤 노이즈를 만들고 가우시안 블러로 부드럽게 한다.
 * 원본 크기 변위 맵을 만들지 않고, 렌더러가 이 격자를 픽셀마다 bilinear 샘플링한다.
 *
 * 격자 크기는 "원본 이미지 공간" 기준(ceil(원본 변 / scale))이라
 * 미리보기·출력 해상도가 달라도 같은 시드면 같은 패턴이 된다.
 */

import { applyGaussianBlur } from './gaussian-blur'

export interface NoiseField {
  w: number
  h: number
  /** 값 범위 [0, 1], 0.5가 변위 0 */
  dx: Float32Array
  dy: Float32Array
}

export function noiseGridSize(origW: number, origH: number, scale: number): { w: number; h: number } {
  if (origW <= 0 || origH <= 0) throw new Error(`noiseGridSize: 크기(${origW}×${origH})는 양수여야 합니다`)
  if (scale <= 0) throw new Error(`noiseGridSize: scale(${scale})는 양수여야 합니다`)
  return { w: Math.max(1, Math.ceil(origW / scale)), h: Math.max(1, Math.ceil(origH / scale)) }
}

export function generateNoiseField(
  w: number,
  h: number,
  blurRatio: number,
  rand: () => number,
): NoiseField {
  const n = w * h
  const rawDx = new Float32Array(n)
  const rawDy = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    rawDx[i] = rand()
    rawDy[i] = rand()
  }
  const blur = blurRatio > 0 && w >= 3 && h >= 3
  return {
    w,
    h,
    dx: blur ? applyGaussianBlur(rawDx, w, h, blurRatio) : rawDx,
    dy: blur ? applyGaussianBlur(rawDy, w, h, blurRatio) : rawDy,
  }
}

/**
 * 부드러운 순환용 필드 합성: 0.5 + (A-0.5)cosθ + (B-0.5)sinθ
 * θ가 한 바퀴 돌면 처음 모양으로 돌아와 끊김 없이 반복된다.
 */
export function blendCircular(a: NoiseField, b: NoiseField, theta: number, out?: NoiseField): NoiseField {
  const c = Math.cos(theta)
  const s = Math.sin(theta)
  const n = a.w * a.h
  const res = out ?? { w: a.w, h: a.h, dx: new Float32Array(n), dy: new Float32Array(n) }
  for (let i = 0; i < n; i++) {
    res.dx[i] = 0.5 + (a.dx[i] - 0.5) * c + (b.dx[i] - 0.5) * s
    res.dy[i] = 0.5 + (a.dy[i] - 0.5) * c + (b.dy[i] - 0.5) * s
  }
  return res
}
