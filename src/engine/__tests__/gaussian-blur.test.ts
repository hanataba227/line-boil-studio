import { describe, it, expect } from 'vitest'
import { createGaussianKernel, createGaussianKernelBySigma, blurSigma, applyGaussianBlur } from '../gaussian-blur'

describe('createGaussianKernel', () => {
  it('반환된 커널의 합이 1.0에 수렴한다 (±0.001)', () => {
    const sizes = [3, 5, 7, 11, 15]
    for (const size of sizes) {
      const kernel = createGaussianKernel(size)
      const sum = kernel.reduce((a, b) => a + b, 0)
      expect(sum).toBeCloseTo(1.0, 3)
    }
  })

  it('커널 크기가 홀수임을 보장한다', () => {
    // 홀수 입력
    const kernel3 = createGaussianKernel(3)
    expect(kernel3.length).toBe(3)
    expect(kernel3.length % 2).toBe(1)

    const kernel7 = createGaussianKernel(7)
    expect(kernel7.length).toBe(7)
    expect(kernel7.length % 2).toBe(1)

    // 짝수 입력은 에러를 던진다 (구현이 짝수 거부)
    expect(() => createGaussianKernel(4)).toThrow()
    expect(() => createGaussianKernel(6)).toThrow()
  })

  it('size=3일 때 중앙값이 최대임을 확인한다', () => {
    const kernel = createGaussianKernel(3)
    expect(kernel).toHaveLength(3)

    const center = kernel[1]
    const left = kernel[0]
    const right = kernel[2]

    expect(center).toBeGreaterThan(left)
    expect(center).toBeGreaterThan(right)
  })

  it('size=1일 때 커널 합이 1.0이고 단일 값이 1.0이다', () => {
    const kernel = createGaussianKernel(1)
    expect(kernel).toHaveLength(1)
    expect(kernel[0]).toBeCloseTo(1.0, 5)
  })
})

describe('applyGaussianBlur', () => {
  it('출력 배열 길이가 입력과 동일하다', () => {
    const width = 10
    const height = 8
    const data = new Float32Array(width * height).fill(0.5)
    const result = applyGaussianBlur(data, width, height, 0.1)

    expect(result).toBeInstanceOf(Float32Array)
    expect(result).toHaveLength(width * height)
  })

  it('균일한 값의 배열에 블러를 적용하면 값이 유지된다', () => {
    const width = 20
    const height = 20
    const constValue = 0.7
    const data = new Float32Array(width * height).fill(constValue)
    const result = applyGaussianBlur(data, width, height, 0.1)

    // 균일한 배열은 블러 후에도 동일한 값이어야 한다
    for (let i = 0; i < result.length; i++) {
      expect(result[i]).toBeCloseTo(constValue, 5)
    }
  })

  it('blurRatio=0.01일 때도 오류 없이 동작한다 (최소 커널)', () => {
    const width = 50
    const height = 50
    const data = new Float32Array(width * height).fill(0.5)

    expect(() => {
      const result = applyGaussianBlur(data, width, height, 0.01)
      expect(result).toHaveLength(width * height)
    }).not.toThrow()
  })

  it('blurRatio=0.20일 때도 정상 동작한다 (최대 커널)', () => {
    const width = 30
    const height = 30
    const data = new Float32Array(width * height)
    // 중앙에 스파이크를 넣고 블러 후 주변으로 퍼지는지 확인
    data[15 * 30 + 15] = 1.0

    const result = applyGaussianBlur(data, width, height, 0.20)
    expect(result).toHaveLength(width * height)

    // 스파이크 위치의 값은 블러 후 감소해야 한다
    expect(result[15 * 30 + 15]).toBeLessThan(1.0)
    // 스파이크 인근 값은 0보다 커야 한다
    expect(result[14 * 30 + 15]).toBeGreaterThan(0)
  })
})

describe('createGaussianKernelBySigma', () => {
  it('홀수 길이·합 1·중앙 최대', () => {
    for (const sigma of [0.2, 0.5, 0.9, 1.4, 3]) {
      const k = createGaussianKernelBySigma(sigma)
      expect(k.length % 2).toBe(1)
      expect(k.length).toBe(2 * Math.max(1, Math.ceil(3 * sigma)) + 1)
      expect(k.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6)
      expect(Math.max(...k)).toBe(k[(k.length - 1) / 2])
    }
  })

  it('sigma 0.5는 예전 3칸 커널과 거의 같다', () => {
    const k = createGaussianKernelBySigma(0.5)
    const old = createGaussianKernel(3)
    expect(k[2]).toBeCloseTo(old[1], 2)
    expect(k[1]).toBeCloseTo(old[0], 2)
  })

  it('sigma가 0 이하이면 에러', () => {
    expect(() => createGaussianKernelBySigma(0)).toThrow()
  })
})

describe('blurSigma', () => {
  it('비율이 커지면 격자가 작아도 sigma가 계속 커진다', () => {
    for (const [w, h] of [[38, 20], [10, 10], [94, 94], [300, 160]]) {
      let prev = 0
      for (let r = 0.01; r <= 0.2001; r += 0.01) {
        const s = blurSigma(w, h, r)
        expect(s).toBeGreaterThan(prev)
        prev = s
      }
    }
  })

  it('기본값 0.02는 작은 격자에서 예전과 같은 세기(0.5)', () => {
    expect(blurSigma(38, 20, 0.02)).toBeCloseTo(0.5, 6)
  })

  it('큰 격자에서는 짧은 변 × 비율 / 6', () => {
    expect(blurSigma(600, 400, 0.1)).toBeCloseTo((400 * 0.1) / 6, 6)
  })
})

describe('applyGaussianBlur: 작은 격자', () => {
  it('38×20 격자에서 0.02와 0.1의 결과가 다르고, 0.1이 더 매끄럽다', () => {
    const w = 38
    const h = 20
    let seed = 7
    const data = new Float32Array(w * h).map(() => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 2 ** 32
    })
    const std = (a: Float32Array) => {
      const m = a.reduce((x, y) => x + y, 0) / a.length
      return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length)
    }
    const a = applyGaussianBlur(data, w, h, 0.02)
    const b = applyGaussianBlur(data, w, h, 0.1)
    expect(Array.from(a)).not.toEqual(Array.from(b))
    expect(std(b)).toBeLessThan(std(a) * 0.8)
  })
})
