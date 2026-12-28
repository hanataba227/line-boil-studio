import type { AppState, ImageFile, ProcessingParams, GIFResult, PresetId, StrengthLevel } from '../types'
import { DEFAULT_PARAMS, PRESETS, findPreset, modernize, pickPresetParams } from '../constants/presets'
import { randomSeed } from '../engine/rng'

// ─── State & Reducer ──────────────────────────────────────────────────────────

export type Action =
  | { type: 'SET_IMAGE'; payload: ImageFile }
  | { type: 'SET_PARAMS'; payload: Partial<ProcessingParams> }
  /** level을 빼면 추천 단계 */
  | { type: 'SET_PRESET'; payload: PresetId; level?: StrengthLevel }
  /** 예전 계산으로 만든 설정을 새 계산으로 */
  | { type: 'MODERNIZE' }
  | { type: 'REROLL' }
  | { type: 'SET_SEED'; payload: number }
  | { type: 'RESET' }
  | { type: 'START' }
  | { type: 'PROGRESS'; payload: number }
  | { type: 'DONE'; payload: GIFResult }
  | { type: 'STOP' }
  | { type: 'SET_ERROR'; payload: string | null }

export interface ExtendedAppState extends AppState {
  error: string | null
}

/** 현재 설정과 같은 기본 프리셋·단계 (없으면 null) */
function active(params: ProcessingParams): Pick<AppState, 'activePreset' | 'activeLevel'> {
  const found = findPreset(params)
  return { activePreset: found?.id ?? null, activeLevel: found?.level ?? null }
}

export const initialState: ExtendedAppState = {
  imageFile: null,
  params: DEFAULT_PARAMS,
  seed: randomSeed(),
  ...active(DEFAULT_PARAMS),
  gifResult: null,
  isProcessing: false,
  progress: null,
  error: null,
}

/** 설정이 바뀌면 이전 결과는 현재 설정과 다르므로 비운다 (다운로드 = 항상 현재 설정) */
export function reducer(state: ExtendedAppState, action: Action): ExtendedAppState {
  switch (action.type) {
    case 'SET_IMAGE':
      return { ...state, imageFile: action.payload, gifResult: null, error: null }
    case 'SET_PARAMS': {
      const params = { ...state.params, ...action.payload }
      return { ...state, params, ...active(params), gifResult: null }
    }
    case 'MODERNIZE': {
      const params = modernize(state.params)
      return { ...state, params, ...active(params), gifResult: null }
    }
    case 'SET_PRESET': {
      const preset = PRESETS.find((p) => p.id === action.payload)
      if (!preset) return state
      return {
        ...state,
        activePreset: preset.id,
        activeLevel: action.level ?? preset.recommended,
        params: { ...state.params, ...pickPresetParams(preset.levels[action.level ?? preset.recommended]) },
        gifResult: null,
      }
    }
    case 'RESET':
      return {
        ...state,
        params: DEFAULT_PARAMS,
        ...active(DEFAULT_PARAMS),
        seed: randomSeed(),
        gifResult: null,
      }
    case 'REROLL':
      return { ...state, seed: randomSeed(), gifResult: null }
    case 'SET_SEED':
      if (action.payload === state.seed) return state
      return { ...state, seed: action.payload >>> 0, gifResult: null }
    case 'START':
      return { ...state, isProcessing: true, progress: 0, error: null }
    case 'PROGRESS':
      return { ...state, progress: action.payload }
    case 'DONE':
      return { ...state, isProcessing: false, progress: null, gifResult: action.payload }
    case 'STOP':
      return { ...state, isProcessing: false, progress: null }
    case 'SET_ERROR':
      return { ...state, error: action.payload }
    default:
      return state
  }
}

/** 저장된 설정·공유 링크를 반영한 초기 상태 */
export function initState(settings: { params: ProcessingParams; seed: number }): ExtendedAppState {
  return {
    ...initialState,
    params: settings.params,
    seed: settings.seed,
    ...active(settings.params),
  }
}
