import { describe, it, expect } from 'vitest'
import { DEFAULT_PARAMS } from '../../constants/presets'
import { PURPOSES } from '../../constants/purposes'
import { decodeSettings, encodeSettings } from '../../state/persist'
import type { ImageFile } from '../../types'
import { canvasLayout, outputPlacement } from '../canvas'
import { isSolid } from '../image'
import { executeJob, type EncodeOptions, type JobMessage } from '../job'
import type { RenderSpec } from '../render'

const params = (id: 'line' | 'discord' | 'kakao', padding = 0) => ({ ...DEFAULT_PARAMS, ...PURPOSES.find((p) => p.id === id)!.params, padding })
const image = (width: number, height: number): ImageFile => ({ name: 'a', width, height, dpi: null, dataUrl: '', format: 'PNG' })
const SHAPES = [[1600, 2000], [2000, 1600], [1000, 1000], [3001, 777], [333, 4000], [320, 270], [50, 40], [1185, 1000]]

describe('스티커 크기', () => {
  it('LINE: 320×270 안에 들어가고 한 변이 270 이상이고 짝수다. 비율은 지킨다', () => {
    for (const padding of [0, 64])
      for (const [w, h] of SHAPES) {
        const p = outputPlacement(image(w, h), params('line', padding))
        expect(p.width).toBeLessThanOrEqual(320)
        expect(p.height).toBeLessThanOrEqual(270)
        expect(Math.max(p.width, p.height)).toBeGreaterThanOrEqual(270)
        expect([p.width % 2, p.height % 2]).toEqual([0, 0])
        // 짝수로 맞추느라 달라지는 것은 1px까지
        expect(Math.abs(p.width - (w + 2 * padding) * p.factor)).toBeLessThanOrEqual(1)
        expect(Math.abs(p.height - (h + 2 * padding) * p.factor)).toBeLessThanOrEqual(1)
        expect(p.x + p.w).toBeLessThanOrEqual(p.width)
        expect(p.y + p.h).toBeLessThanOrEqual(p.height)
      }
  })

  it.each([['discord', 320], ['kakao', 360]] as const)('%s: 언제나 정해진 정사각형이고 그림을 가운데에 둔다', (id, side) => {
    for (const padding of [0, 64])
      for (const [w, h] of SHAPES) {
        const p = outputPlacement(image(w, h), params(id, padding))
        expect([p.width, p.height]).toEqual([side, side])
        expect(Math.abs(p.x - (side - p.w) / 2)).toBeLessThan(1)
        expect(Math.abs(p.y - (side - p.h) / 2)).toBeLessThan(1)
      }
    // 미리보기도 정사각형이다
    const box = canvasLayout(1600, 2000, params(id))
    expect(box.boxW).toBe(box.boxH)
  })

  it('설정 링크로 옮겨도 그대로다', () => {
    for (const id of ['line', 'discord', 'kakao'] as const) {
      expect(decodeSettings(encodeSettings({ params: params(id), seed: 7 }))?.params).toMatchObject(PURPOSES.find((p) => p.id === id)!.params)
    }
  })
})

describe('그림에 배경이 있는가', () => {
  const make = (alpha: (x: number, y: number) => number) => {
    const img = new ImageData(20, 20)
    for (let i = 0; i < 400; i++) img.data[i * 4 + 3] = alpha(i % 20, Math.floor(i / 20))
    return img
  }
  const all = { x: 0, y: 0, w: 20, h: 20 }

  it('투명한 곳이 있으면 아니고, 꽉 차 있으면 그렇다', () => {
    expect(isSolid(make(() => 255), all)).toBe(true)
    expect(isSolid(make((x) => (x < 5 ? 0 : 255)), all)).toBe(false)
  })

  it('모서리만 투명한 것은 배경이 있는 것으로, 그림 밖의 여백은 보지 않는다', () => {
    expect(isSolid(make((x, y) => (x + y === 0 ? 0 : 255)), all)).toBe(true)
    expect(isSolid(make((x) => (x < 5 ? 0 : 255)), { x: 5, y: 0, w: 15, h: 20 })).toBe(true)
  })
})

// ── APNG 파일을 직접 읽어 규격을 확인한다 ──────────────────────

interface Apng {
  colorType: number
  frames: number
  plays: number
  /** 장면마다 보여 주는 시간 (초) */
  delays: number[]
  colors: number
}
function readApng(b: Uint8Array): Apng {
  const v = new DataView(b.buffer, b.byteOffset, b.length)
  const out: Apng = { colorType: b[25], frames: 0, plays: -1, delays: [], colors: 0 }
  for (let o = 8; o < b.length; ) {
    const len = v.getUint32(o)
    const type = String.fromCharCode(...b.subarray(o + 4, o + 8))
    const d = o + 8
    if (type === 'acTL') [out.frames, out.plays] = [v.getUint32(d), v.getUint32(d + 4)]
    if (type === 'fcTL') out.delays.push(v.getUint16(d + 20) / v.getUint16(d + 22))
    if (type === 'PLTE') out.colors = len / 3
    o += 12 + len
  }
  return out
}

const SIZE = 64
async function apng(enc: Partial<EncodeOptions>, frameCount: number) {
  const src = new ImageData(SIZE, SIZE)
  let r = 1
  for (let i = 0; i < src.data.length; i += 4) {
    // 잘 눌리지 않는 자글자글한 그림
    for (let c = 0; c < 3; c++) src.data[i + c] = (r = (r * 16807) % 2147483647) & 255
    src.data[i + 3] = i % 256 < 40 ? 0 : 255
  }
  const spec: RenderSpec = {
    frameCount, noiseW: 8, noiseH: 8, style: 'jitter', strength: 2, blurRatio: 0.05,
    lineOnly: false, lineVer: 2, lineThreshold: 0.4, side: SIZE, edge: 0,
  }
  let res: Extract<JobMessage, { type: 'encoded' }> | null = null
  await executeJob(
    {
      kind: 'encode', width: SIZE, height: SIZE, buffer: src.data.buffer as ArrayBuffer, spec, seed: 1,
      format: 'APNG', fps: 8, transparent: true, compact: false, name: 'a', spriteLayout: 'grid', ...enc,
    },
    (m) => {
      if (m.type === 'error') throw new Error(m.message)
      if (m.type === 'encoded') res = m
    },
  )
  const { buffer, eased } = res!
  const bytes = new Uint8Array(buffer)
  return { size: bytes.length, eased, ...readApng(bytes) }
}

describe('APNG', () => {
  it('어떤 속도에서도 장면 시간의 합이 정확히 1초이고, 반복 횟수가 적힌다', async () => {
    for (const fps of [5, 6, 7, 11, 12, 13, 17, 19]) {
      const a = await apng({ fps, loops: 4 }, fps)
      expect(a).toMatchObject({ frames: fps, plays: 4 })
      expect(a.delays).toHaveLength(fps)
      expect(Math.round(a.delays.reduce((s, d) => s + d * 1000, 0))).toBe(1000)
    }
  })

  it('반복 횟수를 정하지 않으면 끝없이 반복한다', async () => {
    expect((await apng({}, 3)).plays).toBe(0)
  })

  it('한도 안이면 원래 색 그대로, 넘으면 들어올 때까지만 색을 줄인다', async () => {
    const plain = await apng({ maxBytes: 1e9 }, 3)
    expect(plain).toMatchObject({ colorType: 6, eased: false })
    const some = await apng({ maxBytes: plain.size - 1 }, 3)
    expect(some).toMatchObject({ colorType: 3, eased: true })
    expect(some.colors).toBeGreaterThan(128)
    expect(some.size).toBeLessThan(plain.size)
    const more = await apng({ maxBytes: some.size - 1 }, 3)
    expect(more.colors).toBeLessThanOrEqual(128)
    expect(more.size).toBeLessThan(some.size)
    // 아무리 줄여도 넘으면 가장 작은 것을 준다
    expect((await apng({ maxBytes: 1 }, 3)).colors).toBeLessThanOrEqual(32)
  })
})
