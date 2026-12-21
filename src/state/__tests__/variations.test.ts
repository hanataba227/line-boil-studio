import { describe, it, expect } from 'vitest'
import {
  cellParams,
  cellTag,
  initialVariations,
  isCurrentCell,
  presetCells,
  variationReducer,
  type VariationState,
} from '../variations'
import { DEFAULT_PARAMS, PRESETS } from '../../constants/presets'
import type { SavedPreset } from '../../types'

const seeds = [11, 22, 33, 44, 55, 66, 77, 88, 99]
const custom = (id: string, createdAt: number): SavedPreset => ({
  id,
  name: `내 ${id}`,
  createdAt,
  params: { ...PRESETS[0].params, strength: 2.5, style: 'smooth' },
})

const open = (s: VariationState = initialVariations, currentSeed = 7) =>
  variationReducer(s, { type: 'OPEN', currentSeed, seeds, custom: [] })

describe('변형 보기 상태', () => {
  it('열면 패턴 비교 4칸: 첫 칸은 지금 시드, 나머지는 서로 다른 새 시드', () => {
    const s = open()
    expect(s.open).toBe(true)
    expect(s.cells.map((c) => c.seed)).toEqual([7, 11, 22, 33])
    expect(new Set(s.cells.map((c) => c.key)).size).toBe(4)
  })

  it('닫았다 다시 열면 지금 시드가 칸에 있으면 그대로, 없으면 새로 만든다', () => {
    const s = open()
    const closed = variationReducer(s, { type: 'CLOSE' })
    expect(open(closed, 22).cells).toBe(s.cells)
    expect(open(closed, 999).cells.map((c) => c.seed)).toEqual([999, 11, 22, 33])
  })

  it('개수를 늘리면 칸을 덧붙이고, 줄이면 앞에서부터 남긴다', () => {
    const s = open()
    const nine = variationReducer(s, { type: 'SET_COUNT', count: 9, seeds: [100, 200, 300, 400, 500, 600] })
    expect(nine.cells.map((c) => c.seed)).toEqual([7, 11, 22, 33, 100, 200, 300, 400, 500])
    const six = variationReducer(nine, { type: 'SET_COUNT', count: 6, seeds })
    expect(six.cells.map((c) => c.seed)).toEqual([7, 11, 22, 33, 100, 200])
  })

  it('새로 섞기는 고른 칸은 그대로, 나머지만 새 시드 (V6)', () => {
    let s = open()
    s = variationReducer(s, { type: 'TOGGLE_SELECT', key: s.cells[1].key })
    s = variationReducer(s, { type: 'TOGGLE_SELECT', key: s.cells[3].key })
    const before = s.cells
    const after = variationReducer(s, { type: 'RESHUFFLE', seeds: [501, 502, 503] })
    expect(after.cells[1]).toBe(before[1])
    expect(after.cells[3]).toBe(before[3])
    expect([after.cells[0].seed, after.cells[2].seed]).toEqual([501, 502])
    expect(after.cells.filter((c) => c.selected)).toHaveLength(2)
  })

  it('선택 해제 (CLEAR_SELECTION)', () => {
    let s = open()
    s = variationReducer(s, { type: 'TOGGLE_SELECT', key: s.cells[0].key })
    expect(variationReducer(s, { type: 'CLEAR_SELECTION' }).cells.some((c) => c.selected)).toBe(false)
  })

  it('프리셋 비교: 기본 7종 → 최근 내 프리셋 순, 최대 9칸 (V3-1)', () => {
    const cells = presetCells([custom('a', 1), custom('b', 3), custom('c', 2)], 5)
    expect(cells).toHaveLength(9)
    expect(cells.slice(0, 7).map((c) => c.preset?.kind === 'builtin' && c.preset.id)).toEqual(PRESETS.map((p) => p.id))
    expect(cells.slice(7).map((c) => c.preset?.kind === 'custom' && c.preset.preset.id)).toEqual(['b', 'c'])
    expect(cells.every((c) => c.seed === 5)).toBe(true)
  })

  it('프리셋 비교로 바꾸고 패턴 바꾸기를 누르면 모든 칸이 같은 새 시드', () => {
    let s = open()
    s = variationReducer(s, { type: 'SET_MODE', mode: 'preset', currentSeed: 7, seeds, custom: [] })
    expect(s.cells).toHaveLength(7)
    s = variationReducer(s, { type: 'NEW_PATTERN', seed: 42 })
    expect(s.cells.every((c) => c.seed === 42)).toBe(true)
  })

  it('cellParams: 프리셋 칸은 효과 값만 바꾸고 출력 설정은 유지', () => {
    const params = { ...DEFAULT_PARAMS, outputFormat: 'APNG' as const, background: 'transparent' as const, padding: 12 }
    const [subtle] = presetCells([], 1)
    const p = cellParams(subtle, params)
    expect(p).toMatchObject({ ...PRESETS[0].params, outputFormat: 'APNG', background: 'transparent', padding: 12 })
    const seedCell = open().cells[1]
    expect(cellParams(seedCell, params)).toBe(params)
  })

  it('isCurrentCell / cellTag', () => {
    const s = open()
    expect(isCurrentCell(s.cells[0], DEFAULT_PARAMS, 7)).toBe(true)
    expect(isCurrentCell(s.cells[1], DEFAULT_PARAMS, 7)).toBe(false)
    expect(cellTag(s.cells[1])).toBe(`s${(11).toString(36)}`)

    const cells = presetCells([custom('mine', 1)], 7)
    const bold = cells.find((c) => c.preset?.kind === 'builtin' && c.preset.id === 'bold')!
    const boldParams = { ...DEFAULT_PARAMS, ...PRESETS.find((p) => p.id === 'bold')!.params }
    expect(isCurrentCell(bold, boldParams, 7)).toBe(true)
    expect(isCurrentCell(bold, boldParams, 8)).toBe(false)
    expect(isCurrentCell(cells[0], boldParams, 7)).toBe(false)
    expect(cellTag(bold)).toBe('bold')
    expect(cellTag(cells[7])).toBe('mine')
  })
})
