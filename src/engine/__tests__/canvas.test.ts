import { describe, it, expect } from 'vitest'
import { DEFAULT_PARAMS, MAX_OUTPUT_PX } from '../../constants/presets'
import type { CanvasRatio, ImageFile, ProcessingParams } from '../../types'
import { SNS_SIZES, canvasFill, canvasKey, canvasLayout, outputPlacement, previewPlacement } from '../canvas'
import { outputDims } from '../encoder'
import { buildSpec } from '../spec'

const image = (width: number, height: number): ImageFile => ({ name: 'a', width, height, dpi: null, dataUrl: '', format: 'PNG' })
const params = (p: Partial<ProcessingParams>): ProcessingParams => ({ ...DEFAULT_PARAMS, ...p })
const RATIOS = Object.keys(SNS_SIZES) as Exclude<CanvasRatio, 'original'>[]
const IMAGES = [image(1200, 630), image(300, 600), image(777, 777), image(1081, 1347)]

describe('canvasLayout', () => {
  it('원본 비율은 네 변에 같은 여백만 붙인다', () => {
    expect(canvasLayout(100, 60, params({ padding: 8 }))).toEqual({ boxW: 116, boxH: 76, x: 8, y: 8 })
  })

  it('여백 채우기: 그림 전체와 최소 여백을 담고 가운데 둔다', () => {
    const l = canvasLayout(1000, 500, params({ canvasRatio: '1:1', padding: 20 }))
    expect(l).toEqual({ boxW: 1040, boxH: 1040, x: 20, y: 270 })
  })

  it('자르기: 그림 안의 가장 큰 판, 여백은 쓰지 않는다', () => {
    const l = canvasLayout(1000, 500, params({ canvasRatio: '1:1', canvasFit: 'crop', padding: 20 }))
    expect(l).toEqual({ boxW: 500, boxH: 500, x: -250, y: 0 })
  })

  it('모든 비율·그림에서 판 비율이 맞는다', () => {
    for (const canvasRatio of RATIOS)
      for (const canvasFit of ['pad', 'crop'] as const)
        for (const img of IMAGES) {
          const l = canvasLayout(img.width, img.height, params({ canvasRatio, canvasFit }))
          expect(l.boxW / l.boxH).toBeCloseTo(SNS_SIZES[canvasRatio].w / SNS_SIZES[canvasRatio].h, 6)
        }
  })
})

describe('긴 변 1080px까지', () => {
  const at = (w: number, h: number, padding = 0) => outputPlacement(image(w, h), params({ outputScale: 'long1080', padding }))

  it('여백까지 합쳐 1080px을 넘지 않는다', () => {
    for (const [w, h] of [[1080, 1080], [3000, 2000], [2000, 3000], [1081, 1347], [5000, 40], [900, 900], [1079, 333]])
      for (const padding of [0, 4, 52, 128]) {
        const p = at(w, h, padding)
        expect(Math.max(p.width, p.height)).toBeLessThanOrEqual(1080)
        expect(p.w + 2 * p.x).toBe(p.width)
        expect(p.h + 2 * p.y).toBe(p.height)
      }
  })

  it('여백이 없으면 비율이 그대로이고 긴 변이 꼭 1080px이다', () => {
    expect(at(1600, 2000)).toMatchObject({ width: 864, height: 1080, x: 0, y: 0 })
    expect(at(4000, 3000)).toMatchObject({ width: 1080, height: 810 })
  })

  it('작은 그림은 100%와 같다', () => {
    for (const padding of [0, 60]) expect(at(800, 600, padding)).toEqual(outputPlacement(image(800, 600), params({ padding })))
  })

  it('비율을 고르면 판의 긴 변을 줄인다', () => {
    const p = outputPlacement(image(4000, 4000), params({ canvasRatio: '4:5', canvasSize: 'image', outputScale: 'long1080', padding: 128 }))
    expect(p).toMatchObject({ width: 864, height: 1080 })
  })
})

describe('outputPlacement', () => {
  it('원본 비율은 이전 계산과 같다 (배율·여백 반올림)', () => {
    expect(outputPlacement(image(800, 600), params({ outputScale: 0.5, padding: 20 }))).toEqual({
      width: 420, height: 320, x: 10, y: 10, w: 400, h: 300, factor: 0.5,
    })
  })

  it('SNS 크기는 그림 크기·출력 배율과 상관없이 권장 크기', () => {
    for (const canvasRatio of RATIOS)
      for (const img of IMAGES) {
        const o = outputPlacement(img, params({ canvasRatio, outputScale: 0.25 }))
        expect({ w: o.width, h: o.height }).toEqual(SNS_SIZES[canvasRatio])
      }
  })

  it('자르기는 판을 빈틈없이 덮고, 여백 채우기는 그림이 판을 넘지 않는다', () => {
    for (const canvasRatio of RATIOS)
      for (const canvasSize of ['sns', 'image'] as const)
        for (const img of IMAGES) {
          const c = outputPlacement(img, params({ canvasRatio, canvasSize, canvasFit: 'crop' }))
          expect(c.x <= 0 && c.y <= 0 && c.x + c.w >= c.width && c.y + c.h >= c.height).toBe(true)
          const p = outputPlacement(img, params({ canvasRatio, canvasSize }))
          expect(p.x >= 0 && p.y >= 0 && p.x + p.w <= p.width && p.y + p.h <= p.height).toBe(true)
        }
  })

  it('그림 해상도 유지: 그림 크기 그대로, 출력 배율 적용', () => {
    const p = { canvasRatio: '9:16', canvasSize: 'image' } as const
    expect(outputPlacement(image(900, 900), params(p))).toMatchObject({ width: 900, height: 1600, w: 900, h: 900 })
    expect(outputPlacement(image(900, 900), params({ ...p, outputScale: 0.5 }))).toMatchObject({ width: 450, height: 800, w: 450 })
  })

  it('그림 해상도 유지 100%에서는 그림을 다시 샘플링하지 않는다', () => {
    for (const canvasRatio of RATIOS)
      for (const canvasFit of ['pad', 'crop'] as const)
        for (const img of IMAGES) {
          const o = outputPlacement(img, params({ canvasRatio, canvasFit, canvasSize: 'image', padding: 12 }))
          expect([o.w, o.h, o.factor]).toEqual([img.width, img.height, 1])
        }
  })

  it('여백이 커져도 캔버스 긴 변은 한도를 넘지 않는다', () => {
    const o = outputPlacement(image(4000, 1000), params({ canvasRatio: '9:16', canvasSize: 'image' }))
    expect(Math.max(o.width, o.height)).toBe(MAX_OUTPUT_PX)
  })

  it('MP4는 모든 비율에서 짝수 크기', () => {
    for (const canvasRatio of RATIOS)
      for (const canvasSize of ['sns', 'image'] as const) {
        const d = outputDims(IMAGES[3], params({ canvasRatio, canvasSize, outputFormat: 'MP4' }))
        expect([d.fullW % 2, d.fullH % 2]).toEqual([0, 0])
      }
  })
})

describe('미리보기 = 출력', () => {
  it('그림 위치 비율과 노이즈 격자가 같고, 미리보기는 한도 안에 든다', () => {
    for (const canvasRatio of RATIOS)
      for (const canvasFit of ['pad', 'crop'] as const) {
        const p = params({ canvasRatio, canvasFit })
        const out = outputPlacement(IMAGES[0], p)
        const pre = previewPlacement(1200, 630, p, 480)
        expect(Math.max(pre.width, pre.height)).toBeLessThanOrEqual(480)
        expect(Math.abs(pre.x / pre.width - out.x / out.width)).toBeLessThan(0.01)
        expect(Math.abs(pre.w / pre.width - out.w / out.width)).toBeLessThan(0.01)
        const a = buildSpec(p, 1200, 630, out.factor)
        const b = buildSpec(p, 1200, 630, pre.factor)
        expect([a.noiseW, a.noiseH]).toEqual([b.noiseW, b.noiseH])
      }
  })
})

describe('배경', () => {
  it('흰색 / 투명 / 고른 색', () => {
    expect(canvasFill(params({}))).toBe('#ffffff')
    expect(canvasFill(params({ background: 'transparent' }))).toBeNull()
    expect(canvasFill(params({ background: 'color', backgroundColor: '#123456' }))).toBe('#123456')
  })

  it('canvasKey는 결과가 달라질 때만 바뀐다', () => {
    const crop = { canvasRatio: '1:1', canvasFit: 'crop' } as const
    expect(canvasKey(params({ ...crop, padding: 8 }))).toBe(canvasKey(params({ ...crop, padding: 16 })))
    expect(canvasKey(params({ backgroundColor: '#000000' }))).toBe(canvasKey(params({})))
    expect(canvasKey(params({ canvasRatio: '1:1' }))).not.toBe(canvasKey(params(crop)))
  })
})
