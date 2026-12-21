import { describe, it, expect } from 'vitest'
import { blendCircular, generateNoiseField, noiseGridSize } from '../displacement'
import { mulberry32 } from '../rng'

describe('noiseGridSize', () => {
  it('원본 크기 / scale 을 올림한다', () => {
    expect(noiseGridSize(100, 50, 32)).toEqual({ w: 4, h: 2 })
  })
  it('최소 1칸', () => {
    expect(noiseGridSize(3, 3, 64)).toEqual({ w: 1, h: 1 })
  })
  it('0 이하 입력은 오류', () => {
    expect(() => noiseGridSize(0, 10, 8)).toThrow()
    expect(() => noiseGridSize(10, 10, 0)).toThrow()
  })
})

describe('generateNoiseField', () => {
  it('격자 크기만큼 [0,1] 값을 만든다', () => {
    const f = generateNoiseField(6, 5, 0.1, mulberry32(1))
    expect(f.dx).toHaveLength(30)
    expect(f.dy).toHaveLength(30)
    for (const v of [...f.dx, ...f.dy]) {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(1)
    }
  })
  it('같은 시드 → 같은 필드', () => {
    const a = generateNoiseField(8, 8, 0.1, mulberry32(5))
    const b = generateNoiseField(8, 8, 0.1, mulberry32(5))
    expect(Array.from(a.dx)).toEqual(Array.from(b.dx))
  })
  it('블러를 주면 분산이 줄어든다', () => {
    const variance = (arr: Float32Array) => {
      const m = arr.reduce((s, v) => s + v, 0) / arr.length
      return arr.reduce((s, v) => s + (v - m) ** 2, 0) / arr.length
    }
    const raw = generateNoiseField(32, 32, 0, mulberry32(3))
    const blurred = generateNoiseField(32, 32, 0.2, mulberry32(3))
    expect(variance(blurred.dx)).toBeLessThan(variance(raw.dx))
  })
})

describe('blendCircular', () => {
  it('θ=0이면 A, θ=π/2면 B와 같다 (순환 루프의 시작·1/4 지점)', () => {
    const a = generateNoiseField(4, 4, 0, mulberry32(1))
    const b = generateNoiseField(4, 4, 0, mulberry32(2))
    const at0 = blendCircular(a, b, 0)
    const at90 = blendCircular(a, b, Math.PI / 2)
    at0.dx.forEach((v, i) => expect(v).toBeCloseTo(a.dx[i], 5))
    at90.dx.forEach((v, i) => expect(v).toBeCloseTo(b.dx[i], 5))
  })
})
