import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { DEFAULT_PARAMS } from '../../constants/presets'
import type { RenderSpec } from '../../engine/render'
import { HoldMask } from '../../state/hold-mask'
import type { ImageFile } from '../../types'

const calls: { seed: number; signal?: AbortSignal; w: number; spec: RenderSpec }[] = []
let gate: Promise<void> | null = null

vi.mock('../../engine/image', () => ({
  loadImage: vi.fn(async () => ({})),
  rasterize: vi.fn((_img: unknown, p: { width: number; height: number }) => new ImageData(p.width, p.height)),
}))

vi.mock('../../engine/lines', () => ({
  lineMapFor: async (_img: unknown, sensitivity: number) => ({ data: new Uint8Array([sensitivity * 100]), w: 1, h: 1, empty: false }),
}))
vi.mock('../../engine/frame-client', () => ({
  isAbortError: (e: unknown) => (e as Error)?.name === 'AbortError',
  renderPreviewFrames: vi.fn(async (src: ImageData, spec: RenderSpec, seed: number, opts: { signal?: AbortSignal }) => {
    calls.push({ seed, signal: opts.signal, w: src.width, spec })
    if (gate) await gate
    if (opts.signal?.aborted) throw Object.assign(new Error('취소'), { name: 'AbortError' })
    return [new ImageData(src.width, src.height)]
  }),
}))

const { useVariationFrames, VARIATION_PX } = await import('../useVariationFrames')

const image = (name: string, width = 960, height = 480): ImageFile => ({
  name,
  width,
  height,
  dpi: null,
  dataUrl: `data:${name}`,
  format: 'PNG',
})
const items = (seeds: number[]) => seeds.map((seed, i) => ({ key: `k${i}`, params: DEFAULT_PARAMS, seed }))

beforeEach(() => {
  calls.length = 0
  gate = null
})

describe('useVariationFrames', () => {
  it('칸을 240px로 차례대로 렌더해 모든 칸의 프레임을 돌려준다', async () => {
    const img = image('a')
    const { result } = renderHook(() => useVariationFrames(img, DEFAULT_PARAMS, items([1, 2, 3, 4])))
    await waitFor(() => expect(Object.keys(result.current.frames)).toHaveLength(4))
    expect(calls.map((c) => c.seed)).toEqual([1, 2, 3, 4])
    expect(calls[0].w).toBe(VARIATION_PX)
    await waitFor(() => expect(result.current.rendering).toBe(false))
  })

  it('닫혀 있으면(칸 없음) 아무것도 만들지 않는다', async () => {
    renderHook(() => useVariationFrames(image('a'), DEFAULT_PARAMS, []))
    await new Promise((r) => setTimeout(r, 250))
    expect(calls).toHaveLength(0)
  })

  it('한 칸만 바뀌면 그 칸만 다시 만든다 (캐시)', async () => {
    const img = image('a')
    const { result, rerender } = renderHook(({ list }) => useVariationFrames(img, DEFAULT_PARAMS, list), {
      initialProps: { list: items([1, 2, 3, 4]) },
    })
    await waitFor(() => expect(Object.keys(result.current.frames)).toHaveLength(4))
    calls.length = 0
    rerender({ list: items([1, 2, 9, 4]) })
    await waitFor(() => expect(calls.map((c) => c.seed)).toEqual([9]))
  })

  it('만드는 중에 이미지를 바꾸면 이전 작업을 취소하고 새 이미지로 다시 시작한다', async () => {
    let release!: () => void
    gate = new Promise((r) => (release = r))
    const list = items([1, 2])
    const { result, rerender } = renderHook(({ img }) => useVariationFrames(img, DEFAULT_PARAMS, list), {
      initialProps: { img: image('a') },
    })
    await waitFor(() => expect(calls).toHaveLength(1))
    const first = calls[0].signal!
    rerender({ img: image('b', 480, 960) })
    expect(first.aborted).toBe(true)
    release()
    gate = null
    await waitFor(() => expect(Object.keys(result.current.frames)).toHaveLength(2))
    // 새 이미지(세로로 긴)는 높이가 240px → 폭 120px
    expect(calls.slice(-2).map((c) => c.w)).toEqual([120, 120])
    expect(result.current.frames.k0[0].width).toBe(120)
  })

  it('닫은 사이에 그림을 바꾸고 다시 열면 이전 그림의 프레임이 나오지 않는다', async () => {
    const list = items([1, 2])
    const a = image('a')
    const seen: number[] = []
    const { result, rerender } = renderHook(
      ({ img, l }) => {
        const r = useVariationFrames(img, DEFAULT_PARAMS, l)
        for (const f of Object.values(r.frames)) seen.push(f[0].width)
        return r
      },
      { initialProps: { img: a, l: list } },
    )
    await waitFor(() => expect(Object.keys(result.current.frames)).toHaveLength(2))
    const b = image('b', 480, 960)
    rerender({ img: a, l: [] })
    rerender({ img: b, l: [] })
    seen.length = 0
    rerender({ img: b, l: list })
    await waitFor(() => expect(Object.keys(result.current.frames)).toHaveLength(2))
    expect(new Set(seen)).toEqual(new Set([120]))
  })

  it('선만 떨기 칸에는 그 민감도의 선 지도를, 칠한 곳은 모든 칸에 넘긴다. 칠한 것이 바뀌면 다시 만든다', async () => {
    const img = image('a')
    const hold = new HoldMask(img)
    const list = [
      { key: 'k0', params: DEFAULT_PARAMS, seed: 1 },
      { key: 'k1', params: { ...DEFAULT_PARAMS, lineOnly: true, lineSensitivity: 0.4 }, seed: 1 },
    ]
    renderHook(() => useVariationFrames(img, DEFAULT_PARAMS, list, VARIATION_PX, hold))
    await waitFor(() => expect(calls).toHaveLength(2))
    expect(calls.map((c) => c.spec.lines?.data[0])).toEqual([undefined, 40])
    expect(calls[0].spec.hold).toBeUndefined()
    act(() => hold.invert())
    await waitFor(() => expect(calls).toHaveLength(4))
    expect(calls[3].spec.hold?.data[0]).toBe(255)
    expect(calls[3].spec.place).toMatchObject({ w: 240, h: 120 })
    // 되돌리면 새 버전이지만 칠한 곳이 없으므로 처음 만든 것을 다시 쓴다
    act(() => hold.undo())
    await new Promise((r) => setTimeout(r, 300))
    expect(calls).toHaveLength(4)
  })
})
