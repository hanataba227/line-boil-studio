import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { DEFAULT_PARAMS } from '../../constants/presets'
import { buildSpec } from '../spec'
import { renderNoiseFields } from '../frame-client'

/** 시작 방식만 확인하는 가짜 Worker */
class FakeWorker {
  static all: FakeWorker[] = []
  static blobFails: 'no' | 'throws' | 'errors' = 'no'
  onmessage: ((e: { data: unknown }) => void) | null = null
  onerror: ((e: { message: string }) => void) | null = null
  sent: unknown[] = []
  terminated = false
  constructor(readonly url: string) {
    if (this.blob && FakeWorker.blobFails === 'throws') throw new DOMException('blocked', 'SecurityError')
    FakeWorker.all.push(this)
    if (!this.blob) return
    queueMicrotask(() =>
      FakeWorker.blobFails === 'errors' ? this.onerror?.({ message: '' }) : this.onmessage?.({ data: 'ready' }),
    )
  }
  get blob() {
    return this.url.startsWith('blob:')
  }
  postMessage(req: unknown) {
    this.sent.push(req)
    queueMicrotask(() => this.onmessage?.({ data: { type: 'noise', buffers: [], w: 1, h: 1 } }))
  }
  terminate() {
    this.terminated = true
  }
}

const job = (opts = {}) => renderNoiseFields(buildSpec(DEFAULT_PARAMS, 100, 100, 1), 1, opts)

beforeEach(() => {
  FakeWorker.all = []
  FakeWorker.blobFails = 'no'
  URL.createObjectURL = vi.fn(() => 'blob:x')
  vi.stubGlobal('Worker', FakeWorker)
})
afterEach(() => vi.unstubAllGlobals())

describe('Worker 시작', () => {
  it('보안 정책을 물려받는 blob: 주소로 시작하고, 준비된 뒤에 일을 보낸다', async () => {
    await job()
    expect(FakeWorker.all.map((w) => w.blob)).toEqual([true])
    expect(FakeWorker.all[0].sent).toHaveLength(1)
    expect(FakeWorker.all[0].terminated).toBe(true)
  })

  it.each(['throws', 'errors'] as const)('blob:으로 시작할 수 없으면(%s) 원래 주소로 시작한다', async (how) => {
    FakeWorker.blobFails = how
    await expect(job()).resolves.toMatchObject({ w: 1 })
    const last = FakeWorker.all[FakeWorker.all.length - 1]
    expect(last.blob).toBe(false)
    expect(last.url).toContain('frames.worker')
    expect(last.sent).toHaveLength(1)
    expect(FakeWorker.all.every((w) => w.terminated)).toBe(true)
  })

  it('준비되기 전에 취소하면 일을 보내지 않는다', async () => {
    const ctrl = new AbortController()
    const p = job({ signal: ctrl.signal })
    ctrl.abort()
    await expect(p).rejects.toMatchObject({ name: 'AbortError' })
    await Promise.resolve()
    expect(FakeWorker.all[0].terminated).toBe(true)
  })
})
