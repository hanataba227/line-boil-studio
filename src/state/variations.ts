/**
 * 변형 보기 상태 (저장·공유 링크에는 넣지 않는다)
 *
 * - 패턴 비교: 같은 설정, 칸마다 다른 시드. 첫 칸은 지금 시드로 시작한다.
 * - 프리셋 비교: 같은 시드, 칸마다 다른 프리셋 (기본 7종 → 최근 내 프리셋, 최대 9칸)
 *
 * 무작위 시드는 reducer 밖에서 뽑아 액션에 담는다 (reducer는 순수 함수).
 */

import type { PresetId, PresetParams, ProcessingParams, SavedPreset } from '../types'
import { PRESETS, matchesPreset, pickPresetParams } from '../constants/presets'

export type VariationMode = 'seed' | 'preset'
export type VariationCount = 4 | 6 | 9
export const VARIATION_COUNTS: VariationCount[] = [4, 6, 9]
/** 프리셋 비교 최대 칸 수 */
export const PRESET_CELLS_MAX = 9

export type CellPreset = { kind: 'builtin'; id: PresetId } | { kind: 'custom'; preset: SavedPreset }

export interface VariationCell {
  key: string
  seed: number
  preset?: CellPreset
  selected: boolean
}

export interface VariationState {
  open: boolean
  mode: VariationMode
  count: VariationCount
  cells: VariationCell[]
}

export const initialVariations: VariationState = { open: false, mode: 'seed', count: 4, cells: [] }

export type VariationAction =
  /** seeds: 칸마다 쓸 새 시드 후보 (최소 9개) */
  | { type: 'OPEN'; currentSeed: number; seeds: number[]; custom: SavedPreset[] }
  | { type: 'CLOSE' }
  | { type: 'SET_MODE'; mode: VariationMode; currentSeed: number; seeds: number[]; custom: SavedPreset[] }
  | { type: 'SET_COUNT'; count: VariationCount; seeds: number[] }
  | { type: 'TOGGLE_SELECT'; key: string }
  | { type: 'CLEAR_SELECTION' }
  /** 패턴 비교: 고르지 않은 칸만 새 시드 */
  | { type: 'RESHUFFLE'; seeds: number[] }
  /** 프리셋 비교: 모든 칸에 같은 새 시드 */
  | { type: 'NEW_PATTERN'; seed: number }

let keySeq = 0
const newKey = () => `v${++keySeq}`

/** 패턴 비교 칸: 지금 시드 + 새 시드들 */
export function seedCells(currentSeed: number, count: number, seeds: number[]): VariationCell[] {
  return [currentSeed, ...seeds].slice(0, count).map((seed) => ({ key: newKey(), seed, selected: false }))
}

/** 프리셋 비교 칸: 기본 프리셋 → 최근에 만든 내 프리셋 순, 최대 9칸 */
export function presetCells(custom: SavedPreset[], seed: number): VariationCell[] {
  const recent = [...custom].sort((a, b) => b.createdAt - a.createdAt)
  const presets: CellPreset[] = [
    ...PRESETS.map((p) => ({ kind: 'builtin' as const, id: p.id })),
    ...recent.map((p) => ({ kind: 'custom' as const, preset: p })),
  ].slice(0, PRESET_CELLS_MAX)
  return presets.map((preset) => ({
    key: preset.kind === 'builtin' ? `p:${preset.id}` : `c:${preset.preset.id}`,
    seed,
    preset,
    selected: false,
  }))
}

function cellsFor(mode: VariationMode, count: number, currentSeed: number, seeds: number[], custom: SavedPreset[]) {
  return mode === 'seed' ? seedCells(currentSeed, count, seeds) : presetCells(custom, currentSeed)
}

export function variationReducer(state: VariationState, action: VariationAction): VariationState {
  switch (action.type) {
    case 'OPEN': {
      if (state.open) return state
      // 패턴 비교는 지금 시드가 칸에 남아 있으면 그대로 이어 보고, 없으면 새로 만든다.
      // 프리셋 비교는 내 프리셋이 바뀌었을 수 있어 항상 새로 만든다.
      const keep = state.mode === 'seed' && state.cells.some((c) => c.seed === action.currentSeed)
      return {
        ...state,
        open: true,
        cells: keep ? state.cells : cellsFor(state.mode, state.count, action.currentSeed, action.seeds, action.custom),
      }
    }
    case 'CLOSE':
      return state.open ? { ...state, open: false } : state
    case 'SET_MODE':
      if (action.mode === state.mode) return state
      return {
        ...state,
        mode: action.mode,
        cells: cellsFor(action.mode, state.count, action.currentSeed, action.seeds, action.custom),
      }
    case 'SET_COUNT': {
      if (action.count === state.count) return state
      if (state.mode !== 'seed') return { ...state, count: action.count }
      const cells =
        action.count < state.cells.length
          ? state.cells.slice(0, action.count)
          : [
              ...state.cells,
              ...action.seeds
                .slice(0, action.count - state.cells.length)
                .map((seed) => ({ key: newKey(), seed, selected: false })),
            ]
      return { ...state, count: action.count, cells }
    }
    case 'TOGGLE_SELECT':
      return {
        ...state,
        cells: state.cells.map((c) => (c.key === action.key ? { ...c, selected: !c.selected } : c)),
      }
    case 'CLEAR_SELECTION':
      return { ...state, cells: state.cells.map((c) => (c.selected ? { ...c, selected: false } : c)) }
    case 'RESHUFFLE': {
      let i = 0
      return {
        ...state,
        cells: state.cells.map((c) => (c.selected ? c : { key: newKey(), seed: action.seeds[i++], selected: false })),
      }
    }
    case 'NEW_PATTERN':
      return { ...state, cells: state.cells.map((c) => ({ ...c, seed: action.seed })) }
    default:
      return state
  }
}

export function presetParamsOf(preset: CellPreset): PresetParams {
  if (preset.kind === 'custom') return preset.preset.params
  const id = preset.id
  return PRESETS.find((x) => x.id === id)!.params
}

/** 칸 하나를 렌더·생성할 때 쓰는 설정 (출력 설정은 현재 설정 그대로) */
export function cellParams(cell: VariationCell, params: ProcessingParams): ProcessingParams {
  if (!cell.preset) return params
  return { ...params, ...pickPresetParams(presetParamsOf(cell.preset)) }
}

/** 지금 적용된 설정과 같은 칸인가 (V7) */
export function isCurrentCell(cell: VariationCell, params: ProcessingParams, seed: number): boolean {
  if (cell.seed !== seed) return false
  if (!cell.preset) return true
  return matchesPreset(params, presetParamsOf(cell.preset))
}

/** 무늬 비교에서 모든 칸을 체크했으면 새로 섞을 칸이 없다 */
export function canMix(state: VariationState): boolean {
  return state.mode !== 'seed' || state.cells.some((c) => !c.selected)
}

/** 받을 파일 이름의 구분자: 패턴 비교는 s{시드36진수}, 프리셋 비교는 프리셋 id */
export function cellTag(cell: VariationCell): string {
  if (!cell.preset) return `s${cell.seed.toString(36)}`
  return cell.preset.kind === 'builtin' ? cell.preset.id : cell.preset.preset.id
}
