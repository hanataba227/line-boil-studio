import { describe, it, expect } from 'vitest'
import { reducer, initialState } from '../reducer'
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
    expect(s.activePreset).toBe('Custom')
  })

  it('프리셋 값과 일치하면 해당 프리셋을 활성화한다', () => {
    const s = reducer(initialState, { type: 'SET_PRESET', payload: 'Bold' })
    expect(s.activePreset).toBe('Bold')
    expect(s.params.strength).toBe(2)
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
