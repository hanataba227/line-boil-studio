import { describe, it, expect } from 'vitest'
import { reducer, initialState, initState } from '../reducer'
import { DEFAULT_PARAMS, PRESETS, STRENGTH_LEVELS, findPreset } from '../../constants/presets'
import type { SavedFile } from '../../types'

const result: SavedFile = { blob: new Blob(['x']), objectUrl: 'blob:x', filename: 'a.gif', picked: '' }

const withResult = { ...initialState, file: result }

describe('App reducer', () => {
  it('파라미터 변경 시 이전 결과를 비운다', () => {
    const s = reducer(withResult, { type: 'SET_PARAMS', payload: { strength: 3 } })
    expect(s.file).toBeNull()
    expect(s.activePreset).toBeNull()
  })

  it('프리셋을 고르면 추천 단계로 활성화한다', () => {
    const s = reducer(initialState, { type: 'SET_PRESET', payload: 'bold' })
    expect([s.activePreset, s.activeLevel]).toEqual(['bold', 'high'])
    expect(s.params.strength).toBe(5)
  })

  it('모든 프리셋·단계를 고를 수 있고, 다시 읽어도 같은 프리셋·단계로 인식한다', () => {
    const seen = new Set<string>()
    for (const p of PRESETS)
      for (const level of STRENGTH_LEVELS) {
        const s = reducer(initialState, { type: 'SET_PRESET', payload: p.id, level })
        expect([s.activePreset, s.activeLevel]).toEqual([p.id, level])
        const back = initState({ params: s.params, seed: 1 })
        expect([back.activePreset, back.activeLevel]).toEqual([p.id, level])
        seen.add(JSON.stringify(p.levels[level]))
      }
    expect(seen.size).toBe(PRESETS.length * 3)
  })

  it('다른 프리셋을 고르면 단계는 그 프리셋의 추천으로 돌아간다', () => {
    const low = reducer(initialState, { type: 'SET_PRESET', payload: 'bold', level: 'low' })
    expect(reducer(low, { type: 'SET_PRESET', payload: 'soft' }).activeLevel).toBe('mid')
  })

  it('MODERNIZE: 예전 기본 프리셋은 지금 프리셋으로, 직접 조절한 값은 계산만 바꾼다', () => {
    const old = { ...DEFAULT_PARAMS, calc: 1 as const }
    const bold = initState({ params: { ...old, strength: 2, scale: 16, blurRatio: 0.1, outputFormat: 'MP4' }, seed: 1 })
    expect(bold.activePreset).toBeNull()
    const next = reducer(bold, { type: 'MODERNIZE' })
    expect([next.activePreset, next.activeLevel]).toEqual(['bold', 'high'])
    expect(next.params).toMatchObject({ calc: 2, strength: 5, outputFormat: 'MP4' })

    const custom = reducer(initState({ params: { ...old, strength: 3.3 }, seed: 1 }), { type: 'MODERNIZE' })
    expect(custom.params).toEqual({ ...DEFAULT_PARAMS, strength: 3.3 })
  })

  it('프리셋은 떨림 방식·선만 떨기도 바꾸고, 출력 설정은 그대로 둔다', () => {
    const start = { ...initialState, params: { ...DEFAULT_PARAMS, outputFormat: 'MP4' as const, outputScale: 0.5 as const } }
    const lines = reducer(start, { type: 'SET_PRESET', payload: 'line-only' })
    expect(lines.params).toMatchObject({ lineOnly: true, lineSensitivity: 0.6, outputFormat: 'MP4', outputScale: 0.5 })

    const flow = reducer(lines, { type: 'SET_PRESET', payload: 'flow' })
    expect(flow.params).toMatchObject({ style: 'smooth', lineOnly: false, frameCount: 8, outputFormat: 'MP4' })
    expect(flow.activePreset).toBe('flow')
  })

  it('findPreset: 떨림 방식이 다르면 다른 프리셋, 선만 떨기가 꺼져 있으면 민감도는 무시', () => {
    expect(findPreset(DEFAULT_PARAMS)).toEqual({ id: 'subtle', level: 'mid' })
    expect(findPreset({ ...DEFAULT_PARAMS, calc: 1 })).toBeNull()
    expect(findPreset({ ...DEFAULT_PARAMS, style: 'smooth' })).toBeNull()
    expect(findPreset({ ...DEFAULT_PARAMS, lineSensitivity: 0.2 })?.id).toBe('subtle')
    expect(findPreset({ ...DEFAULT_PARAMS, strength: 0.1 + 0.2 + 0.7 })?.id).toBe('subtle') // 부동소수 오차 허용
  })

  it('SET_SEED는 시드를 정하고 결과를 비운다 (같은 시드면 그대로)', () => {
    const s = reducer(withResult, { type: 'SET_SEED', payload: 12345 })
    expect(s.seed).toBe(12345)
    expect(s.file).toBeNull()
    expect(reducer(s, { type: 'SET_SEED', payload: 12345 })).toBe(s)
  })

  it('다시 섞기는 시드를 바꾸고 결과를 비운다', () => {
    const s = reducer(withResult, { type: 'REROLL' })
    expect(s.seed).not.toBe(withResult.seed)
    expect(s.file).toBeNull()
  })

  it('만드는 중에 새 그림을 넣으면 바로 만들 수 있는 상태로 돌아간다', () => {
    const busy = { ...reducer(initialState, { type: 'START' }), progress: 0.4 }
    const image = { name: 'b', width: 1, height: 1, dpi: null, dataUrl: 'data:b', format: 'PNG' as const }
    expect(reducer(busy, { type: 'SET_IMAGE', payload: image })).toMatchObject({ isProcessing: false, progress: null, imageFile: image })
  })

  it('다음 조작을 하면 지난 오류를 지운다', () => {
    const failed = reducer(initialState, { type: 'SET_ERROR', payload: '실패' })
    expect(reducer(failed, { type: 'SET_PARAMS', payload: { fps: 9 } }).error).toBeNull()
    expect(reducer(failed, { type: 'REROLL' }).error).toBeNull()
    expect(reducer(failed, { type: 'RESET' })).toMatchObject({ error: null, activePreset: 'bold', activeLevel: 'high' })
  })

  it('APPLY는 설정과 무늬를 한 번에 바꾸고 그림은 둔다', () => {
    const image = { name: 'b', width: 1, height: 1, dpi: null, dataUrl: 'data:b', format: 'PNG' as const }
    const before = { ...initialState, imageFile: image, file: result, error: '실패' }
    const params = { ...initialState.params, strength: 1.23 }
    expect(reducer(before, { type: 'APPLY', payload: { params, seed: 9 } })).toMatchObject({
      params,
      seed: 9,
      activePreset: null,
      imageFile: image,
      file: null,
      error: null,
    })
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
    expect(s.file).toBe(result)
  })
})
