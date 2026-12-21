import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { DEFAULT_PARAMS } from '../../constants/presets'
import type { ProcessingParams } from '../../types'

const calls: { name: string; strength: number; seed: number }[] = []
const gates = new Map<string, Promise<void>>()
const failOnce = new Set<string>()

vi.mock('../../engine/batch', async () => {
  const actual = await vi.importActual<typeof import('../../engine/batch')>('../../engine/batch')
  return {
    ...actual,
    exportOne: async (file: File, params: ProcessingParams, seed: number, _m: unknown, opts: { signal?: AbortSignal; onProgress?: (p: number) => void }) => {
      calls.push({ name: file.name, strength: params.strength, seed })
      opts.onProgress?.(0.5)
      const gate = gates.get(file.name)
      if (gate) {
        await Promise.race([
          gate,
          new Promise((_, reject) =>
            opts.signal?.addEventListener('abort', () => reject(Object.assign(new Error('취소'), { name: 'AbortError' }))),
          ),
        ])
      }
      if (file.name.startsWith('bad') && (failOnce.has(file.name) || !file.name.includes('once'))) {
        failOnce.delete(file.name)
        throw new actual.BatchItemError('image', 'PNG, JPG, WebP 파일만 지원합니다.')
      }
      const name = file.name.replace(/\.[^.]+$/, '')
      return { name, blob: new Blob([name]), filename: `lineboil_${name}_T.gif`, format: 'GIF' as const }
    },
  }
})

const { useBatchQueue } = await import('../useBatchQueue')

const msgs = { unsupported: 'u', tooLarge: 't', readFailed: 'r', loadFailed: 'l' }
const files = (...names: string[]) => names.map((n) => new File([n], n, { type: 'image/png' }))
const setup = (params = DEFAULT_PARAMS, seed = 1) =>
  renderHook(({ p, s }) => useBatchQueue(p, s, msgs), { initialProps: { p: params, s: seed } })
const statuses = (r: { current: ReturnType<typeof import('../useBatchQueue').useBatchQueue> }) =>
  r.current.items.map((it) => `${it.file.name}:${it.status}`)

beforeEach(() => {
  calls.length = 0
  gates.clear()
  failOnce.clear()
})

describe('useBatchQueue', () => {
  it('파일을 넣으면 처리하지 않고 대기열에 둔다, 빼고 시작하면 남은 것만 처리', async () => {
    const { result } = setup()
    act(() => result.current.add(files('a.png', 'b.png', 'c.png', 'd.png', 'e.png')))
    expect(result.current.items).toHaveLength(5)
    expect(result.current.items.every((it) => it.status === 'queued')).toBe(true)
    expect(calls).toHaveLength(0)
    act(() => result.current.remove(result.current.items[1].id))
    act(() => result.current.start())
    await waitFor(() => expect(result.current.running).toBe(false))
    expect(calls.map((c) => c.name)).toEqual(['a.png', 'c.png', 'd.png', 'e.png'])
    expect(statuses(result)).toEqual(['a.png:done', 'c.png:done', 'd.png:done', 'e.png:done'])
    expect(result.current.items[0].result?.filename).toBe('lineboil_a_T.gif')
  })

  it('30장을 넘으면 앞의 30장만 넣고 빠진 수를 알려 준다', () => {
    const { result } = setup()
    act(() => result.current.add(files(...Array.from({ length: 35 }, (_, i) => `f${i}.png`))))
    expect(result.current.items).toHaveLength(30)
    expect(result.current.dropped).toBe(5)
    act(() => result.current.add(files('more.png')))
    expect(result.current.items).toHaveLength(30)
    expect(result.current.dropped).toBe(1)
    act(() => result.current.clear())
    expect(result.current.items).toHaveLength(0)
    expect(result.current.dropped).toBe(0)
  })

  it('처리 중 상태와 진행률, 실패는 이유와 함께 남고 나머지는 완료', async () => {
    let release!: () => void
    gates.set('b.png', new Promise((r) => (release = r)))
    const { result } = setup()
    act(() => result.current.add(files('a.png', 'b.png', 'bad.png', 'c.png')))
    act(() => result.current.start())
    await waitFor(() => expect(statuses(result)[1]).toBe('b.png:running'))
    expect(result.current.items[1].progress).toBe(0.5)
    expect(statuses(result)).toEqual(['a.png:done', 'b.png:running', 'bad.png:queued', 'c.png:queued'])
    act(() => release())
    await waitFor(() => expect(result.current.running).toBe(false))
    expect(statuses(result)).toEqual(['a.png:done', 'b.png:done', 'bad.png:failed', 'c.png:done'])
    expect(result.current.items[2].error).toEqual({ kind: 'image', message: 'PNG, JPG, WebP 파일만 지원합니다.', size: undefined })
  })

  it('실패만 다시: 실패한 파일만 다시 처리한다', async () => {
    failOnce.add('bad-once.png')
    const { result } = setup()
    act(() => result.current.add(files('a.png', 'bad-once.png')))
    act(() => result.current.start())
    await waitFor(() => expect(result.current.running).toBe(false))
    expect(statuses(result)).toEqual(['a.png:done', 'bad-once.png:failed'])
    calls.length = 0
    act(() => result.current.retryFailed())
    await waitFor(() => expect(result.current.running).toBe(false))
    expect(calls.map((c) => c.name)).toEqual(['bad-once.png'])
    expect(statuses(result)).toEqual(['a.png:done', 'bad-once.png:done'])
  })

  it('처리 중 취소하면 완료된 결과는 남고, 하던 파일은 대기로 돌아간다', async () => {
    gates.set('b.png', new Promise(() => {}))
    const { result } = setup()
    act(() => result.current.add(files('a.png', 'b.png', 'c.png')))
    act(() => result.current.start())
    await waitFor(() => expect(statuses(result)[1]).toBe('b.png:running'))
    act(() => result.current.cancel())
    await waitFor(() => expect(result.current.running).toBe(false))
    expect(statuses(result)).toEqual(['a.png:done', 'b.png:queued', 'c.png:queued'])
    expect(result.current.items[0].result).toBeDefined()
    expect(calls.map((c) => c.name)).toEqual(['a.png', 'b.png'])
  })

  it('모든 파일은 시작할 때의 설정·시드로 처리한다 (B10)', async () => {
    let release!: () => void
    gates.set('a.png', new Promise((r) => (release = r)))
    const { result, rerender } = setup({ ...DEFAULT_PARAMS, strength: 1.5 }, 42)
    act(() => result.current.add(files('a.png', 'b.png')))
    act(() => result.current.start())
    await waitFor(() => expect(calls).toHaveLength(1))
    rerender({ p: { ...DEFAULT_PARAMS, strength: 3 }, s: 7 })
    act(() => release())
    await waitFor(() => expect(result.current.running).toBe(false))
    expect(calls.map((c) => [c.strength, c.seed])).toEqual([
      [1.5, 42],
      [1.5, 42],
    ])
  })

  it('처리 중인 파일은 뺄 수 없다', async () => {
    gates.set('a.png', new Promise(() => {}))
    const { result } = setup()
    act(() => result.current.add(files('a.png')))
    act(() => result.current.start())
    await waitFor(() => expect(statuses(result)).toEqual(['a.png:running']))
    act(() => result.current.remove(result.current.items[0].id))
    expect(result.current.items).toHaveLength(1)
    act(() => result.current.cancel())
  })
})
