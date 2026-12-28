import { describe, it, expect } from 'vitest'
import { buildCropSpec, buildSpec, sizeRatio } from '../spec'
import { generateFrames, noiseFrames, type RenderSpec } from '../render'
import { THUMB_PX, thumbSide } from '../thumb'
import { DEFAULT_PARAMS, PRESETS } from '../../constants/presets'
import type { ProcessingParams } from '../../types'
import calc1Frames from './fixtures/calc1-frames.json'

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1)

/** 필드 하나의 평균 제곱 이동량 (격자 사이 보간 포함, 렌더 px) */
function meanSquare(f: { w: number; h: number; dx: Float32Array; dy: Float32Array }, strength: number): number {
  const Q = 3
  let sum = 0
  for (let y = 0; y < f.h * Q; y++)
    for (let x = 0; x < f.w * Q; x++) {
      const gx = (x / (f.w * Q)) * (f.w - 1)
      const gy = (y / (f.h * Q)) * (f.h - 1)
      const [i, j] = [Math.floor(gx), Math.floor(gy)]
      const [a, b] = [gx - i, gy - j]
      const i1 = Math.min(i + 1, f.w - 1)
      const j1 = Math.min(j + 1, f.h - 1)
      for (const d of [f.dx, f.dy]) {
        const top = d[j * f.w + i] * (1 - a) + d[j * f.w + i1] * a
        const bot = d[j1 * f.w + i] * (1 - a) + d[j1 * f.w + i1] * a
        sum += ((top * (1 - b) + bot * b - 0.5) * 2 * strength) ** 2
      }
    }
  return sum / (f.w * f.h * Q * Q)
}

/** 여러 시드 평균 이동량(RMS, 렌더 px) */
function movement(spec: RenderSpec, seeds = SEEDS): number {
  let sum = 0
  let n = 0
  for (const seed of seeds)
    for (const f of noiseFrames({ ...spec, frameCount: spec.style === 'smooth' ? spec.frameCount : 1 }, seed)) {
      sum += meanSquare(f, spec.strength)
      n++
    }
  return Math.sqrt(sum / n)
}

/** 짧은 변 1080px로 환산한 이동량 */
const shown = (p: ProcessingParams, w: number, h: number, seeds?: number[]) =>
  (movement(buildSpec(p, w, h, 1), seeds) * 1080) / Math.min(w, h)

describe('calc 1: 예전 결과 유지', () => {
  // 기준값은 calc가 생기기 전에 공개한 버전의 코드로 만들었다. 다시 만들지 말 것
  const source = (w: number, h: number) => {
    const im = new ImageData(w, h)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        im.data.set([(x * 37) % 256, (y * 53) % 256, (x + y) % 7 < 2 ? 0 : 230, 255], (y * w + x) * 4)
    return im
  }
  const hash = (d: Uint8ClampedArray) => {
    let h = 2166136261
    for (const v of d) h = Math.imul(h ^ v, 16777619)
    return (h >>> 0).toString(16)
  }

  it.each(calc1Frames.map((c, i) => [i, c] as const))('기준값 %i과 프레임이 같다', (_i, c) => {
    const params = { ...DEFAULT_PARAMS, ...c.params, calc: 1 } as ProcessingParams
    const frames = generateFrames(source(c.outW, c.outH), buildSpec(params, c.w, c.h, c.factor), c.seed)
    expect(frames.map((f) => hash(f.data))).toEqual(c.hashes)
  })
})

describe('calc 2: 그림 크기와 상관없이 같은 세기', () => {
  it('프리셋마다 800~5000px에서 이동량이 강도 값과 같다', () => {
    for (const { id, params } of PRESETS)
      for (const [w, h] of [[800, 1000], [1080, 1350], [2480, 3508], [5000, 4000]]) {
        const px = shown({ ...DEFAULT_PARAMS, ...params }, w, h, SEEDS.slice(0, 12))
        expect(px / params.strength, `${id} ${w}x${h}`).toBeGreaterThan(0.95)
        expect(px / params.strength, `${id} ${w}x${h}`).toBeLessThan(1.05)
      }
  })

  it('슬라이더 끝 값·긴 그림·여백·자르기에서도 목표의 90~110%', () => {
    const shapes: [number, number, Partial<ProcessingParams>][] = [
      [600, 600, {}],
      [400, 3200, {}],
      [1080, 1350, { padding: 128 }],
      [1920, 1080, { canvasRatio: '9:16', canvasFit: 'crop' }],
    ]
    for (const [w, h, extra] of shapes)
      for (const scale of [12, 64])
        for (const blurRatio of [0.01, 0.2]) {
          const px = shown({ ...DEFAULT_PARAMS, ...extra, strength: 1, scale, blurRatio }, w, h)
          expect(px, JSON.stringify([w, h, extra, scale, blurRatio])).toBeGreaterThan(0.9)
          expect(px, JSON.stringify([w, h, extra, scale, blurRatio])).toBeLessThan(1.1)
        }
  })

  it('아주 작은 그림은 짧은 변 360px로 보고 계산한다 (블러를 건너뛰지 않는다)', () => {
    for (const side of [32, 64, 100]) {
      const px = movement(buildSpec({ ...DEFAULT_PARAMS, strength: 1, scale: 64, blurRatio: 0.2 }, side, side, 1), Array.from({ length: 300 }, (_, i) => i))
      expect(px / (360 / 1080)).toBeGreaterThan(0.9)
      expect(px / (360 / 1080)).toBeLessThan(1.1)
    }
  })

  it('크기가 달라도 같은 모양이면 격자가 같다 (소수 오차로 한 칸 늘지 않는다)', () => {
    for (const scale of [4, 12, 20, 36, 60])
      for (let side = 360; side <= 5000; side += 7) {
        const { noiseW, noiseH } = buildSpec({ ...DEFAULT_PARAMS, scale }, side, side, 1)
        expect([noiseW, noiseH]).toEqual([540 / scale, 540 / scale])
      }
  })

  it('아주 긴 그림도 노이즈 격자는 2048칸을 넘지 않는다', () => {
    const { noiseW, noiseH } = buildSpec({ ...DEFAULT_PARAMS, scale: 4 }, 300, 20000, 1)
    expect(Math.max(noiseW, noiseH)).toBeLessThanOrEqual(2048)
  })
})

describe('buildCropSpec: 썸네일 세기 = 큰 미리보기 세기', () => {
  it('두 계산 방식 모두 화면 기준 이동량이 10% 이내로 맞는다', () => {
    const seeds = Array.from({ length: 120 }, (_, i) => i)
    for (const calc of [1, 2] as const)
      for (const { id, params } of PRESETS)
        for (const [w, h] of [[800, 1000], [2480, 3508]]) {
          const p = { ...DEFAULT_PARAMS, ...params, calc }
          const side = thumbSide(w, h)
          // 조각의 한 변은 원본에서 side px → 썸네일 px를 원본 px로 되돌려 비교
          const thumb = (movement(buildCropSpec(p, w, h, side, THUMB_PX), seeds) * side) / THUMB_PX
          const big = movement(buildSpec(p, w, h, 1), seeds.slice(0, 6))
          expect(thumb / big, `calc${calc} ${id} ${w}`).toBeGreaterThan(0.9)
          expect(thumb / big, `calc${calc} ${id} ${w}`).toBeLessThan(1.1)
        }
  })

  it('조각 크기는 그림 크기에 비례하고 그림보다 크지 않다', () => {
    expect(thumbSide(540, 900)).toBe(112)
    expect(thumbSide(2700, 5000)).toBe(560)
    expect(thumbSide(40, 60)).toBe(40)
    expect(sizeRatio(100, 100)).toBeCloseTo(360 / 540)
  })
})
