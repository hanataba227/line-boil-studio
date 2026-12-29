import { beforeEach, describe, it, expect, vi } from 'vitest'
import { DEFAULT_PARAMS } from '../../constants/presets'
import { PURPOSES, X_APP_BYTES } from '../../constants/purposes'
import type { ImageFile, ProcessingParams } from '../../types'

/** 한 픽셀이 차지하는 바이트. 그림마다 압축되는 정도가 다르다 */
let density = 1
const calls: { width: number; height: number; maxBytes?: number }[] = []

vi.mock('../image', () => ({
  loadImage: async () => ({}),
  rasterize: (_: unknown, p: { width: number; height: number }) => ({ width: p.width, height: p.height }),
}))
vi.mock('../frame-client', async (orig) => ({
  ...(await orig<typeof import('../frame-client')>()),
  encodeAnimation: async (
    src: { width: number; height: number },
    _spec: unknown,
    _seed: number,
    enc: { maxBytes?: number },
    opts: { onProgress?: (p: number) => void },
  ) => {
    calls.push({ ...src, maxBytes: enc.maxBytes })
    opts.onProgress?.(0.5)
    opts.onProgress?.(1)
    return { blob: { size: Math.round(src.width * src.height * density) }, eased: !!enc.maxBytes && density > 5 }
  },
}))

const { exportAnimation } = await import('../encoder')

const img: ImageFile = { name: 'a', width: 1600, height: 2000, dpi: null, dataUrl: '', format: 'PNG' }
const X: ProcessingParams = { ...DEFAULT_PARAMS, ...PURPOSES.find((p) => p.id === 'x')!.params }

describe('X의 한도에 맞추기', () => {
  beforeEach(() => {
    calls.length = 0
  })

  it('한도 안이면 한 번만 만들고 줄였다고 하지 않는다', async () => {
    density = 1
    const res = await exportAnimation(img, X, 1)
    expect(calls).toEqual([{ width: 864, height: 1080, maxBytes: X_APP_BYTES }])
    expect(res.fitted).toBeUndefined()
  })

  it('넘으면 비율을 지키며 크기를 줄이고, 진행률은 뒤로 가지 않는다', async () => {
    density = 9
    const progress: number[] = []
    const res = await exportAnimation(img, X, 1, { onProgress: (p) => progress.push(p) })
    expect(res.blob.size).toBeLessThanOrEqual(X_APP_BYTES)
    expect(calls).toHaveLength(2)
    expect(res.fitted).toEqual({ eased: true, size: { width: res.width, height: res.height } })
    expect(res.width / res.height).toBeCloseTo(0.8, 2)
    expect(progress).toEqual([...progress].sort((a, b) => a - b))
    expect(progress.at(-1)).toBe(1)
  })

  it('아주 커도 긴 변을 480px보다 줄이지 않고 끝낸다', async () => {
    density = 500
    const res = await exportAnimation(img, X, 1)
    expect(res.height).toBe(480)
    expect(calls.length).toBeLessThanOrEqual(4)
  })

  it('다른 용도는 커도 줄이지 않는다', async () => {
    density = 9
    const res = await exportAnimation(img, DEFAULT_PARAMS, 1)
    expect(calls).toEqual([{ width: 1600, height: 2000, maxBytes: undefined }])
    expect(res.fitted).toBeUndefined()
  })
})
