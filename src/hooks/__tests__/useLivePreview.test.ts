import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { DEFAULT_PARAMS } from '../../constants/presets'
import { strengthGain } from '../../engine/spec'
import type { ImageFile } from '../../types'

const draws: number[] = []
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
vi.mock('../../engine/webgl', () => ({
  GlBoilRenderer: {
    create: () => {
      let fields = 0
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
        draw: (_i: number, u: { strength: number }) => draws.push(u.strength),
        dispose: () => {},
      }
    },
  },
}))

const { useLivePreview } = await import('../useLivePreview')
const image: ImageFile = { name: 'a', width: 2400, height: 3600, dpi: null, dataUrl: 'data:a', format: 'PNG' }
/** 2400 × 3600 그림을 긴 변 1024px로 줄인 비율 */
const FACTOR = 683 / 2400
const last = () => draws[draws.length - 1]

beforeEach(() => {
  draws.length = 0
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
