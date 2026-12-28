import { describe, it, expect } from 'vitest'
import { DEFAULT_PARAMS } from '../../constants/presets'
import type { ProcessingParams } from '../../types'
import { holdStats, invertHold, newHold, stamp } from '../hold'
import { lineContrast, lineMap, lineMapSize, type LineMap, type Plane } from '../linemap'
import { generateFrames } from '../render'
import { buildSpec, withMaps } from '../spec'
import line1Frames from './fixtures/line1-frames.json'

const W = 360
type Rgba = [number, number, number, number?]
const WHITE: Rgba = [255, 255, 255]

function picture(w: number, h: number, paint: (x: number, y: number) => Rgba) {
  const im = new ImageData(w, h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b, a = 255] = paint(x, y)
      im.data.set([r, g, b, a], (y * w + x) * 4)
    }
  return im
}
const map = (im: ImageData, sensitivity = 0.6) => lineMap(lineContrast(im, lineMapSize(im.width, im.height).side), sensitivity)
const at = (m: Plane, x: number, y: number) => m.data[y * m.w + x]
const fnv = (d: ArrayLike<number>) => {
  let h = 2166136261
  for (let i = 0; i < d.length; i++) h = Math.imul(h ^ d[i], 16777619)
  return (h >>> 0).toString(16)
}
const params = (p: Partial<ProcessingParams>): ProcessingParams => ({ ...DEFAULT_PARAMS, ...p })
const whole = (w: number, h: number) => ({ width: w, height: h, x: 0, y: 0, w, h, factor: 1 })
/** 프레임마다 원본과 다른 픽셀 */
const changed = (src: ImageData, frames: ImageData[], x: number, y: number) =>
  frames.some((f) => [0, 1, 2, 3].some((c) => f.data[(y * src.width + x) * 4 + c] !== src.data[(y * src.width + x) * 4 + c]))

describe('선 지도', () => {
  const cases: [string, Rgba, Rgba][] = [
    ['검은 선', [20, 20, 20], WHITE],
    ['빨간 선', [230, 40, 60], WHITE],
    ['노란 선', [250, 220, 60], WHITE],
    ['연필 선', [175, 175, 175], WHITE],
    ['어두운 바탕의 흰 선', [250, 250, 250], [30, 34, 60]],
    ['투명한 바탕의 흰 선', [255, 255, 255, 255], [0, 0, 0, 0]],
  ]
  it.each(cases)('%s을 찾고 먼 곳은 고정한다', (_name, line, paper) => {
    const m = map(picture(W, W, (x, y) => (x >= 178 && x < 182 && y > 40 && y < 320 ? line : paper)))
    expect(m.empty).toBe(false)
    expect(at(m, 180, 180)).toBeLessThan(40)
    expect(at(m, 60, 180)).toBe(255)
  })

  it('넓은 어두운 면은 테두리만 선이다', () => {
    const m = map(picture(W, W, (x, y) => (x > 80 && x < 280 && y > 80 && y < 280 ? [30, 30, 40] : WHITE)))
    expect(at(m, 82, 180)).toBeLessThan(40)
    expect(at(m, 180, 180)).toBe(255)
  })

  it('바탕뿐인 그림과 얼룩에는 선이 없다', () => {
    expect(map(picture(W, W, () => [128, 140, 150])).empty).toBe(true)
    expect(map(picture(W, W, (x, y) => (x % 60 < 3 && y % 60 < 3 ? [90, 90, 90] : WHITE))).empty).toBe(true)
  })

  it('민감도를 올리면 더 연한 선까지 찾는다', () => {
    const faint = picture(W, W, (x) => (x >= 178 && x < 182 ? [225, 225, 225] : WHITE))
    expect(map(faint, 0.3).empty).toBe(true)
    expect(map(faint, 0.9).empty).toBe(false)
  })

  it('크기를 줄여 만들고 확대하지 않는다', () => {
    expect(lineMapSize(2160, 2700)).toEqual({ w: 540, h: 675, side: 540 })
    expect(lineMapSize(200, 300)).toEqual({ w: 200, h: 300, side: 360 })
    const long = lineMapSize(1000, 30000)
    expect(Math.max(long.w, long.h)).toBeLessThanOrEqual(4096)
  })

  it('계산이 바뀌지 않았다 (바뀌면 예전 링크의 결과가 달라진다)', () => {
    const im = picture(W, 420, (x, y) => {
      const d = Math.abs(Math.hypot(x - 180, y - 200) - 110)
      return d < 3 ? [40 + (x % 90), 60, 90] : x > 250 && y > 330 ? [35, 40, 52] : [250 - (y % 7), 246, 238]
    })
    expect([0.3, 0.6, 0.9].map((s) => fnv(map(im, s).data))).toMatchInlineSnapshot(`
      [
        "b99ebbcb",
        "c49c72d6",
        "e470a135",
      ]
    `)
  })
})

describe('선만 떨기 (lineVer 2)', () => {
  const src = picture(W, W, (x, y) => (x >= 178 && x < 182 ? [200, 40, 60] : x < 90 ? [30, 34, 44] : y < 0 ? WHITE : [250, 246, 238]))
  const run = (p: Partial<ProcessingParams>, maps: { lines?: LineMap; hold?: Plane } = {}) =>
    generateFrames(src, withMaps(buildSpec(params({ lineOnly: true, strength: 3, ...p }), W, W, 1), whole(W, W), maps), 7)

  it('색선은 움직이고 어두운 면의 안쪽은 원본 그대로다', () => {
    const frames = run({}, { lines: map(src) })
    const rows = Array.from({ length: 30 }, (_, i) => 60 + i * 8)
    expect(rows.filter((y) => changed(src, frames, 178, y)).length).toBeGreaterThan(25)
    expect(rows.some((y) => changed(src, frames, 40, y))).toBe(false)
  })

  it('지도가 없으면 조용히 다르게 그리지 않고 오류를 낸다', () => {
    expect(() => run({})).toThrow('선 지도')
  })

  it('칠한 안쪽은 모든 장에서 원본과 같고, 바깥 선은 이어서 움직인다', () => {
    const hold = newHold(W, W)
    stamp(hold, W, W, { x: 180, y: 90 }, { x: 180, y: 90 }, 40)
    const frames = run({ lineOnly: false }, { hold })
    for (let y = 55; y < 125; y += 5) for (let x = 160; x < 200; x += 3) expect(changed(src, frames, x, y)).toBe(false)
    expect(Array.from({ length: 20 }, (_, i) => 200 + i * 6).some((y) => changed(src, frames, 178, y))).toBe(true)
  })
})

describe('예전 방식 (lineVer 1)', () => {
  // 기준값은 선 지도가 생기기 전의 코드로 만들었다. 다시 만들지 말 것
  it.each(line1Frames.map((c, i) => [i, c] as const))('기준값 %i과 프레임이 같다', (_i, c) => {
    const src = picture(c.outW, c.outH, (x, y) => [
      (x * 37) % 256,
      (y * 53) % 256,
      (x + y) % 7 < 2 ? 0 : 230,
      c.alpha && (x + 2 * y) % 5 === 0 ? 90 : 255,
    ])
    const p = params({ ...(c.params as Partial<ProcessingParams>), lineVer: 1 })
    // 가장자리는 나중에 calc 2에 더해졌다
    const frames = generateFrames(src, { ...buildSpec(p, c.w, c.h, c.factor), edge: 0 }, c.seed)
    expect(frames.map((f) => fnv(f.data))).toEqual(c.hashes)
  })
})

describe('가장자리', () => {
  const frame = picture(W, W, (x, y) => (Math.min(x, y, W - 1 - x, W - 1 - y) < 4 ? [20, 20, 20] : WHITE))
  const dark = (im: ImageData) => {
    let n = 0
    for (let i = 0; i < im.data.length; i += 4) n += 255 - im.data[i]
    return n
  }
  const drift = (calc: 1 | 2) => {
    const frames = generateFrames(frame, buildSpec(params({ calc, strength: 5, scale: 16 }), W, W, 1), 3)
    return Math.max(...frames.map((f) => Math.abs(dark(f) / dark(frame) - 1)))
  }
  it('calc 2: 끝에 닿은 테두리선이 부풀거나 사라지지 않는다', () => {
    expect(drift(2)).toBeLessThan(0.05)
    expect(drift(1)).toBeGreaterThan(drift(2))
  })
  it('calc 1에는 넣지 않는다 (예전 링크의 결과가 달라지지 않게)', () => {
    expect(buildSpec(params({ calc: 1 }), 800, 1000, 1).edge).toBe(0)
    expect(buildSpec(params({ calc: 2 }), 800, 1000, 0.5).edge).toBeCloseTo(8)
  })
})

describe('고정 마스크', () => {
  it('겹쳐 칠해도 경계가 번지지 않고, 지우면 0으로 돌아온다', () => {
    const m = newHold(400, 500)
    const p = { x: 200, y: 200 }
    stamp(m, 400, 500, p, p, 30)
    const once = m.data.slice()
    for (let i = 0; i < 5; i++) stamp(m, 400, 500, p, p, 30)
    expect(m.data).toEqual(once)
    stamp(m, 400, 500, p, p, 60, true)
    expect(holdStats(m).empty).toBe(true)
  })

  it('같은 붓으로 따라 지우면 남는 것이 없고, 옆에 칠한 곳은 그대로다', () => {
    const m = newHold(1080, 1350)
    const [a, b] = [{ x: 300, y: 600 }, { x: 700, y: 640 }]
    stamp(m, 1080, 1350, a, b, 20)
    stamp(m, 1080, 1350, a, b, 20, true)
    expect(m.data.every((v) => v === 0)).toBe(true)

    // 14px 옆에 칠한 가는 획
    const down = (p: typeof a) => ({ ...p, y: p.y + 26 })
    stamp(m, 1080, 1350, a, b, 6)
    const alone = m.data.slice()
    stamp(m, 1080, 1350, down(a), down(b), 6)
    stamp(m, 1080, 1350, down(a), down(b), 6, true)
    const held = (d: Uint8Array) => d.reduce((n, v) => n + Number(v === 255), 0)
    expect(held(m.data)).toBe(held(alone))
    // 번진 값은 한 칸 안쪽의 어림만큼만 다르다
    let worst = 0
    for (let i = 0; i < alone.length; i++) worst = Math.max(worst, Math.abs(m.data[i] - alone[i]))
    expect(worst).toBeLessThanOrEqual(12)
  })

  it('지운 뒤에도 경계가 가팔라지지 않는다', () => {
    const m = newHold(1080, 1350)
    stamp(m, 1080, 1350, { x: 540, y: 600 }, { x: 540, y: 600 }, 250)
    for (const r of [6, 40, 120]) stamp(m, 1080, 1350, { x: 540, y: 600 }, { x: 640, y: 660 }, r, true)
    let steep = 0
    for (let y = 0; y < m.h; y++)
      for (let x = 1; x < m.w; x++) steep = Math.max(steep, Math.abs(m.data[y * m.w + x] - m.data[y * m.w + x - 1]))
    // 번지는 폭 27칸: 한 칸에 9.3
    expect(steep).toBeLessThanOrEqual(16)
  })

  it('반대로: 가는 틈도 그대로 뒤집히고, 두 번 뒤집으면 처음과 같다', () => {
    const m = newHold(1000, 1000)
    const [a, b] = [{ x: 200, y: 500 }, { x: 800, y: 500 }]
    const shape = () => m.data.map((v) => Number(v === 255))
    invertHold(m, 1000, 1000)
    stamp(m, 1000, 1000, a, b, 12, true)
    const cut = shape()
    invertHold(m, 1000, 1000)
    expect(shape()).toEqual(cut.map((v) => 1 - v))
    expect(holdStats(m).empty).toBe(false)
    // 칠한 곳에서 멀면 고정이 남지 않는다
    expect(m.data[100 * m.w + 500]).toBe(0)
    const once = m.data.slice()
    invertHold(m, 1000, 1000)
    expect(shape()).toEqual(cut)
    invertHold(m, 1000, 1000)
    expect(m.data).toEqual(once)
  })

  it('붓이 그림에 닿지 않으면 아무것도 남기지 않는다', () => {
    const m = newHold(1000, 1000)
    stamp(m, 1000, 1000, { x: -32, y: 100 }, { x: -32, y: 900 }, 29)
    expect(m.data.every((v) => v === 0)).toBe(true)
  })

  it('아주 긴 그림도 가리킨 곳에 칠해진다', () => {
    const m = newHold(720, 20000)
    stamp(m, 720, 20000, { x: 360, y: 18000 }, { x: 360, y: 18000 }, 20)
    let [sum, n] = [0, 0]
    m.data.forEach((v, i) => {
      if (v === 255) {
        sum += Math.floor(i / m.w) + 0.5
        n++
      }
    })
    expect(Math.abs((sum / n / m.h) * 20000 - 18000)).toBeLessThan(10)
  })

  it('넓이와 다 칠했는지를 센다', () => {
    const m = newHold(400, 500)
    expect(holdStats(m)).toEqual({ empty: true, percent: 0, full: false })
    stamp(m, 400, 500, { x: 50, y: 50 }, { x: 50, y: 50 }, 2)
    expect(holdStats(m)).toEqual({ empty: false, percent: 1, full: false })
    m.data.fill(0)
    invertHold(m, 400, 500)
    expect(holdStats(m)).toEqual({ empty: false, percent: 99, full: true })
  })

  it('큰 그림에서도 1MB를 넘지 않고 비율이 같다', () => {
    const m = newHold(6000, 4000)
    expect(m.data.length).toBeLessThanOrEqual(1.001 * 2 ** 20)
    expect(m.w / m.h).toBeCloseTo(1.5, 2)
    expect(Math.max(newHold(100, 20000).h)).toBeLessThanOrEqual(2048)
  })
})
