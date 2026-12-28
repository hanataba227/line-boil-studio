import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { DEFAULT_PARAMS } from '../../constants/presets'
import { strengthGain } from '../../engine/spec'
import { HoldMask } from '../../state/hold-mask'
import type { ImageFile, ProcessingParams } from '../../types'

const draws: number[] = []
/** 그릴 때마다: 선을 찾은 방식과 그때 올라가 있던 지도·고정 */
const looks: { line: number; map: string | null; held: boolean }[] = []
const lineJobs: { name: string; resolve: () => void }[] = []
/** true면 선 지도가 resolve를 부를 때까지 오지 않는다 */
let slowLines = false
let gate: Promise<void> | null = null
const noise = vi.fn()

vi.mock('../../engine/image', () => ({
  loadImage: vi.fn(async () => ({})),
  rasterize: vi.fn((_img: unknown, p: { width: number; height: number }) => new ImageData(p.width, p.height)),
}))
vi.mock('../../engine/frame-client', () => ({
  isAbortError: () => false,
  renderPreviewFrames: vi.fn(),
  renderNoiseFields: async (...args: unknown[]) => {
    noise(...args)
    if (gate) await gate
    return { fields: [new Float32Array(8)], w: 2, h: 2 }
  },
}))
vi.mock('../../engine/lines', () => ({
  lineMapFor: (image: ImageFile, sensitivity: number) =>
    new Promise((resolve) => {
      const map = { data: new Uint8Array(1), w: 1, h: 1, empty: false, id: `${image.name}:${sensitivity}` }
      const done = () => resolve(map)
      lineJobs.push({ name: map.id, resolve: done })
      if (!slowLines) done()
    }),
}))
vi.mock('../../engine/webgl', () => ({
  GlBoilRenderer: {
    create: () => {
      let fields = 0
      let map: string | null = null
      let held = false
      return {
        maxSize: 4096,
        get frameCount() {
          return fields
        },
        get ready() {
          return fields > 0
        },
        setSource: () => {},
        setFields: (f: unknown[]) => (fields = f.length),
        setLines: (m: { id: string } | null) => (map = m?.id ?? null),
        setHold: (m: unknown) => (held = !!m),
        draw: (_i: number, u: { strength: number; lineOnly: boolean; lineVer: number }) => {
          if (u.lineOnly && u.lineVer === 2 && !map) throw new Error('선 지도가 없습니다.')
          draws.push(u.strength)
          looks.push({ line: u.lineOnly ? u.lineVer : 0, map, held })
        },
        dispose: () => {},
      }
    },
  },
}))

const { reviveScale, useLivePreview } = await import('../useLivePreview')
const image: ImageFile = { name: 'a', width: 2400, height: 3600, dpi: null, dataUrl: 'data:a', format: 'PNG' }
/** 2400 × 3600 그림을 긴 변 1024px로 줄인 비율 */
const FACTOR = 683 / 2400
const last = () => draws[draws.length - 1]

beforeEach(() => {
  draws.length = 0
  looks.length = 0
  lineJobs.length = 0
  slowLines = false
  gate = null
  noise.mockClear()
})

describe('useLivePreview (GPU)', () => {
  it('강도는 바로 반영하고, 블러 보정은 새 노이즈가 도착할 때 함께 바꾼다', async () => {
    const canvas = { current: document.createElement('canvas') }
    const start = { ...DEFAULT_PARAMS, scale: 4, blurRatio: 0.01 }
    const { rerender } = renderHook(({ p }) => useLivePreview(canvas, image, p, 1, { playing: false }), { initialProps: { p: start } })
    const g0 = strengthGain(start, image.width, image.height)
    await waitFor(() => expect(last()).toBeCloseTo(g0 * FACTOR))
    expect(noise).toHaveBeenCalledTimes(1)

    // 강도만 바꾸면 노이즈를 다시 만들지 않는다
    rerender({ p: { ...start, strength: 2 } })
    expect(last()).toBeCloseTo(2 * g0 * FACTOR)
    await new Promise((r) => setTimeout(r, 80))
    expect(noise).toHaveBeenCalledTimes(1)

    // 블러를 바꾼 직후에는 옛 노이즈 + 옛 보정
    let open = () => {}
    gate = new Promise((r) => (open = r))
    const blurred = { ...start, strength: 2, blurRatio: 0.2 }
    rerender({ p: blurred })
    await waitFor(() => expect(noise).toHaveBeenCalledTimes(2))
    expect(last()).toBeCloseTo(2 * g0 * FACTOR)

    open()
    const g1 = strengthGain(blurred, image.width, image.height)
    expect(g1 / g0).toBeGreaterThan(5)
    await waitFor(() => expect(last()).toBeCloseTo(2 * g1 * FACTOR))
  })

  it('크기가 다른 그림으로 바꿔도 새 노이즈를 기다리는 동안 떨림이 튀지 않는다', async () => {
    const canvas = { current: document.createElement('canvas') }
    const { rerender } = renderHook(({ img }) => useLivePreview(canvas, img, DEFAULT_PARAMS, 1, { playing: false }), {
      initialProps: { img: image },
    })
    await waitFor(() => expect(last()).toBeCloseTo(strengthGain(DEFAULT_PARAMS, 2400, 3600) * FACTOR))

    gate = new Promise(() => {})
    draws.length = 0
    rerender({ img: { ...image, width: 400, height: 400, dataUrl: 'data:b' } })
    await waitFor(() => expect(noise).toHaveBeenCalledTimes(2))
    expect(draws.length).toBeGreaterThan(0)
    for (const s of draws) expect(s).toBeCloseTo(strengthGain(DEFAULT_PARAMS, 400, 400))
  })
})

describe('새 무늬가 살아나는 연출', () => {
  const FULL = strengthGain(DEFAULT_PARAMS, image.width, image.height) * FACTOR
  const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)))
  /** 고른 세기에 대한 배율 */
  const scales = (full = FULL) => draws.map((s) => s / full)
  const animated = (full = FULL) => scales(full).some((s) => s < 0.99)

  interface P {
    seed?: number
    playing?: boolean
    p?: ProcessingParams
    img?: ImageFile
  }
  async function start(first: P = {}) {
    const canvas = { current: document.createElement('canvas') }
    const utils = renderHook(
      ({ seed = 1, playing = true, p = DEFAULT_PARAMS, img = image }: P) => useLivePreview(canvas, img, p, seed, { playing }),
      { initialProps: first },
    )
    await waitFor(() => expect(draws.length).toBeGreaterThan(0))
    await wait(60)
    expect(animated(last())).toBe(false)
    draws.length = 0
    return utils
  }
  afterEach(() => vi.unstubAllGlobals())

  it('배율은 0에서 1까지 커지고 1을 넘지 않는다', () => {
    expect(reviveScale(-5)).toBe(0)
    expect(reviveScale(0)).toBe(0)
    expect(reviveScale(200)).toBeCloseTo(0.5)
    expect(reviveScale(400)).toBe(1)
    expect(reviveScale(10_000)).toBe(1)
    for (let ms = 0; ms < 420; ms += 10) expect(reviveScale(ms + 10)).toBeGreaterThanOrEqual(reviveScale(ms))
  })

  it('재생 중에 무늬만 바뀌면 반듯해졌다가 고른 세기까지 돌아온다', async () => {
    const { rerender } = await start()
    rerender({ seed: 2 })
    await waitFor(() => expect(animated()).toBe(true))
    await wait(600)
    const from = scales().findIndex((s) => s < 0.99)
    const curve = scales().slice(from)
    expect(curve[0]).toBeLessThan(0.05)
    expect(Math.max(...curve)).toBeLessThanOrEqual(1.0001)
    for (let i = 1; i < curve.length; i++) expect(curve[i]).toBeGreaterThanOrEqual(curve[i - 1] - 1e-9)
    expect(last()).toBeCloseTo(FULL)
    // 끝난 뒤에는 평소 속도로만 그린다
    draws.length = 0
    await wait(300)
    expect(draws.length).toBeLessThan(5)
  })

  it('멈춘 상태와 움직임 줄이기에서는 바로 바뀐다', async () => {
    const a = await start({ playing: false })
    a.rerender({ seed: 2, playing: false })
    await waitFor(() => expect(draws.length).toBeGreaterThan(0))
    await wait(200)
    expect(animated()).toBe(false)
    a.unmount()

    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    draws.length = 0
    const b = await start()
    b.rerender({ seed: 2 })
    await waitFor(() => expect(noise).toHaveBeenCalledTimes(4))
    await wait(200)
    expect(animated()).toBe(false)
  })

  it('무늬와 함께 떨림, 세기, 속도, 여백, 그림이 바뀌면 나오지 않는다', async () => {
    const changes: P[] = [
      { p: { ...DEFAULT_PARAMS, strength: 2 } },
      { p: { ...DEFAULT_PARAMS, scale: 16 } },
      { p: { ...DEFAULT_PARAMS, fps: 12 } },
      { p: { ...DEFAULT_PARAMS, lineOnly: true } },
      { p: { ...DEFAULT_PARAMS, padding: 40 } },
      { img: { ...image, dataUrl: 'data:c' } },
    ]
    for (const change of changes) {
      const { rerender, unmount } = await start()
      noise.mockClear()
      rerender({ ...change, seed: 2 })
      await waitFor(() => expect(noise).toHaveBeenCalled())
      await wait(200)
      expect(Math.min(...draws) / Math.max(...draws), JSON.stringify(change)).toBeGreaterThan(0.3)
      expect(last()).toBe(Math.max(...draws))
      unmount()
      draws.length = 0
    }
  })

  it('연출 도중 세기를 바꾸거나 멈추면 바로 고른 세기다', async () => {
    const strong = { ...DEFAULT_PARAMS, strength: 2 }
    const a = await start()
    a.rerender({ seed: 2 })
    await waitFor(() => expect(animated()).toBe(true))
    draws.length = 0
    a.rerender({ seed: 2, p: strong })
    await wait(100)
    expect(draws.length).toBeGreaterThan(0)
    for (const s of scales(FULL * 2)) expect(s).toBeCloseTo(1)
    a.unmount()

    draws.length = 0
    const b = await start()
    b.rerender({ seed: 2 })
    await waitFor(() => expect(animated()).toBe(true))
    draws.length = 0
    b.rerender({ seed: 2, playing: false })
    await wait(100)
    expect(scales()).toHaveLength(1)
    expect(last()).toBeCloseTo(FULL)
  })

  it('연달아 눌러도 진행 중인 연출을 이어 간다', async () => {
    const { rerender } = await start()
    for (let seed = 2; seed < 12; seed++) {
      rerender({ seed })
      await wait(90)
    }
    await wait(500)
    const s = scales()
    const starts = s.filter((v, i) => v < 0.05 && (i === 0 || s[i - 1] > 0.5)).length
    expect(starts).toBeGreaterThanOrEqual(1)
    expect(starts).toBeLessThanOrEqual(4)
    expect(last()).toBeCloseTo(FULL)
  })
})

describe('선 지도를 기다리는 동안', () => {
  const lined: ProcessingParams = { ...DEFAULT_PARAMS, lineOnly: true, lineVer: 2 }
  const FULL = strengthGain(lined, image.width, image.height) * FACTOR
  const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)))
  const start = (p = lined) => {
    const canvas = { current: document.createElement('canvas') }
    return renderHook(({ p, img }) => useLivePreview(canvas, img, p, 1, {}), { initialProps: { p, img: image } })
  }

  it('새 그림을 멈춘 채 바로 보여 주고, 지도가 오면 살아난다', async () => {
    slowLines = true
    start()
    await waitFor(() => expect(draws.length).toBeGreaterThan(0))
    await wait(100)
    expect(new Set(draws)).toEqual(new Set([0]))
    draws.length = 0
    lineJobs[0].resolve()
    await wait(10)
    await wait(550)
    expect(draws[0]).toBeLessThan(FULL * 0.1)
    expect(last()).toBeCloseTo(FULL)
    expect(looks[looks.length - 1]).toMatchObject({ line: 2, map: 'a:0.6' })
  })

  it('떨고 있던 그림에서 켜면 지도가 올 때까지 하던 대로 떨고, 민감도를 바꾸면 전의 지도로 떤다', async () => {
    const { rerender } = start(DEFAULT_PARAMS)
    await waitFor(() => expect(draws.length).toBeGreaterThan(0))
    slowLines = true
    looks.length = draws.length = 0
    rerender({ p: lined, img: image })
    await wait(100)
    expect(looks.every((l) => l.line === 0)).toBe(true)
    expect(Math.min(...draws)).toBeCloseTo(FULL)
    lineJobs[0].resolve()
    await wait(50)
    expect(looks[looks.length - 1]).toMatchObject({ line: 2, map: 'a:0.6' })
    rerender({ p: { ...lined, lineSensitivity: 0.8 }, img: image })
    await wait(150)
    expect(looks[looks.length - 1]).toMatchObject({ line: 2, map: 'a:0.6' })
    lineJobs[1].resolve()
    await wait(50)
    expect(looks[looks.length - 1].map).toBe('a:0.8')
    expect(last()).toBeCloseTo(FULL)
  })

  it('다른 그림의 지도로 그리지 않는다', async () => {
    const { rerender } = start()
    await waitFor(() => expect(last()).toBeCloseTo(FULL))
    slowLines = true
    rerender({ p: lined, img: { ...image, name: 'b', dataUrl: 'data:b' } })
    await wait(150)
    expect(last()).toBe(0)
    lineJobs[lineJobs.length - 1].resolve()
    await wait(10)
    await wait(550)
    expect(looks[looks.length - 1].map).toBe('b:0.6')
    expect(last()).toBeCloseTo(FULL)
  })

  it('예전 방식에서는 지도를 만들지 않는다', async () => {
    start({ ...lined, lineVer: 1 })
    await waitFor(() => expect(last()).toBeCloseTo(FULL))
    expect(lineJobs).toHaveLength(0)
    expect(looks[looks.length - 1].line).toBe(1)
  })
})

describe('떨지 않을 곳', () => {
  it('칠하면 멈춰 있어도 바로 다시 그리고, 재생 타이머를 다시 시작하지 않는다', async () => {
    const hold = new HoldMask(image)
    const canvas = { current: document.createElement('canvas') }
    const timers = vi.spyOn(globalThis, 'setInterval')
    renderHook(() => useLivePreview(canvas, image, DEFAULT_PARAMS, 1, { hold }))
    await waitFor(() => expect(draws.length).toBeGreaterThan(0))
    expect(looks[looks.length - 1].held).toBe(false)
    const before = timers.mock.calls.filter(([, ms]) => ms === 1000 / DEFAULT_PARAMS.fps).length
    act(() => {
      hold.begin()
      hold.line({ x: 100, y: 100 }, { x: 200, y: 200 }, 50, false)
    })
    await waitFor(() => expect(looks[looks.length - 1].held).toBe(true))
    act(() => hold.end())
    act(() => hold.clear())
    await waitFor(() => expect(looks[looks.length - 1].held).toBe(false))
    expect(timers.mock.calls.filter(([, ms]) => ms === 1000 / DEFAULT_PARAMS.fps)).toHaveLength(before)
    timers.mockRestore()
  })
})
