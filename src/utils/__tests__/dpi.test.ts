import { describe, it, expect } from 'vitest'
import { OUTPUT_SCALES, calcOutputSize, fitWithin, parseScale } from '../dpi'

describe('calcOutputSize', () => {
  it('배율 1이면 원본 크기 그대로', () => {
    expect(calcOutputSize(800, 600, 72, 1)).toEqual({ w: 800, h: 600 })
  })

  it('숫자 배율을 적용한다', () => {
    expect(calcOutputSize(800, 600, null, 0.5)).toEqual({ w: 400, h: 300 })
    expect(calcOutputSize(801, 601, null, 0.25)).toEqual({ w: 200, h: 150 })
  })

  it("'print300'은 DPI 기준 300 DPI로 환산한다", () => {
    // 600px @150DPI = 4인치 → 300DPI에서 1200px
    expect(calcOutputSize(600, 300, 150, 'print300')).toEqual({ w: 1200, h: 600 })
  })

  it("'print300'에서 DPI 정보가 없으면 원본 크기", () => {
    expect(calcOutputSize(800, 600, null, 'print300')).toEqual({ w: 800, h: 600 })
  })

  it('긴 변이 4096px를 넘으면 비율 유지하며 축소한다', () => {
    expect(calcOutputSize(8192, 4096, null, 1)).toEqual({ w: 4096, h: 2048 })
    expect(calcOutputSize(1000, 2000, 72, 'print300')).toEqual({ w: 2048, h: 4096 })
  })

  it("'long1080'은 긴 변을 1080px까지 줄이고, 작은 그림은 키우지 않는다", () => {
    expect(calcOutputSize(4000, 3000, null, 'long1080')).toEqual({ w: 1080, h: 810 })
    expect(calcOutputSize(1600, 2000, 144, 'long1080')).toEqual({ w: 864, h: 1080 })
    expect(calcOutputSize(800, 600, null, 'long1080')).toEqual({ w: 800, h: 600 })
  })

  it('최소 1px을 보장한다', () => {
    expect(calcOutputSize(2, 1, null, 0.25)).toEqual({ w: 1, h: 1 })
  })
})

describe('parseScale', () => {
  it('글자로 바꿨다가 되돌려도 같고, 모르는 글자는 null이다', () => {
    for (const s of OUTPUT_SCALES) expect(parseScale(String(s))).toBe(s)
    for (const s of ['', '2', 'NaN', 'long', null]) expect(parseScale(s)).toBeNull()
  })
})

describe('fitWithin', () => {
  it('긴 변을 maxPx로 맞춘다', () => {
    expect(fitWithin(1000, 500, 480)).toEqual({ w: 480, h: 240 })
  })
  it('작은 이미지는 확대하지 않는다', () => {
    expect(fitWithin(200, 100, 480)).toEqual({ w: 200, h: 100 })
  })
})
