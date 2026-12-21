import { describe, it, expect } from 'vitest'
import { reducer, initialState, detectPreset } from '../reducer'
import { DEFAULT_PARAMS } from '../../constants/presets'
import type { GIFResult } from '../../types'

const result: GIFResult = {
  blob: new Blob(['x']),
  objectUrl: 'blob:x',
  filename: 'a.gif',
  format: 'GIF',
  width: 1,
  height: 1,
}

const withResult = { ...initialState, gifResult: result }

describe('App reducer', () => {
  it('파라미터 변경 시 이전 결과를 비운다', () => {
    const s = reducer(withResult, { type: 'SET_PARAMS', payload: { strength: 3 } })
    expect(s.gifResult).toBeNull()
    expect(s.activePreset).toBeNull()
  })

  it('프리셋을 고르면 해당 프리셋을 활성화한다', () => {
    const s = reducer(initialState, { type: 'SET_PRESET', payload: 'bold' })
    expect(s.activePreset).toBe('bold')
    expect(s.params.strength).toBe(2)
  })

  it('프리셋은 떨림 방식·선만 떨기도 바꾸고, 출력 설정은 그대로 둔다', () => {
    const start = { ...initialState, params: { ...DEFAULT_PARAMS, outputFormat: 'MP4' as const, outputScale: 0.5 as const } }
    const lines = reducer(start, { type: 'SET_PRESET', payload: 'line-only' })
    expect(lines.params).toMatchObject({ lineOnly: true, lineSensitivity: 0.6, outputFormat: 'MP4', outputScale: 0.5 })

    const flow = reducer(lines, { type: 'SET_PRESET', payload: 'flow' })
    expect(flow.params).toMatchObject({ style: 'smooth', lineOnly: false, frameCount: 8, outputFormat: 'MP4' })
    expect(flow.activePreset).toBe('flow')
  })

  it('detectPreset: 떨림 방식이 다르면 다른 프리셋, 선만 떨기가 꺼져 있으면 민감도는 무시', () => {
    expect(detectPreset(DEFAULT_PARAMS)).toBe('subtle')
    expect(detectPreset({ ...DEFAULT_PARAMS, style: 'smooth' })).toBeNull()
    expect(detectPreset({ ...DEFAULT_PARAMS, lineSensitivity: 0.2 })).toBe('subtle')
    expect(detectPreset({ ...DEFAULT_PARAMS, strength: 0.1 + 0.2 + 0.7 })).toBe('subtle') // 부동소수 오차 허용
  })

  it('SET_SEED는 시드를 정하고 결과를 비운다 (같은 시드면 그대로)', () => {
    const s = reducer(withResult, { type: 'SET_SEED', payload: 12345 })
    expect(s.seed).toBe(12345)
    expect(s.gifResult).toBeNull()
    expect(reducer(s, { type: 'SET_SEED', payload: 12345 })).toBe(s)
  })

  it('다시 섞기는 시드를 바꾸고 결과를 비운다', () => {
    const s = reducer(withResult, { type: 'REROLL' })
    expect(s.seed).not.toBe(withResult.seed)
    expect(s.gifResult).toBeNull()
  })

  it('START → PROGRESS → DONE 흐름', () => {
    let s = reducer(initialState, { type: 'START' })
    expect(s.isProcessing).toBe(true)
    expect(s.progress).toBe(0)
    s = reducer(s, { type: 'PROGRESS', payload: 0.5 })
    expect(s.progress).toBe(0.5)
    s = reducer(s, { type: 'DONE', payload: result })
    expect(s.isProcessing).toBe(false)
    expect(s.progress).toBeNull()
    expect(s.gifResult).toBe(result)
  })
})
