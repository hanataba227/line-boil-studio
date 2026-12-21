import type { AppState, ImageFile, ProcessingParams, GIFResult, PresetId } from '../types'
import { DEFAULT_PARAMS, PRESETS, matchesPreset, pickPresetParams } from '../constants/presets'
import { randomSeed } from '../engine/rng'

// ─── State & Reducer ──────────────────────────────────────────────────────────

export type Action =
  | { type: 'SET_IMAGE'; payload: ImageFile }
  | { type: 'SET_PARAMS'; payload: Partial<ProcessingParams> }
  | { type: 'SET_PRESET'; payload: PresetId }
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

export const initialState: ExtendedAppState = {
  imageFile: null,
  params: DEFAULT_PARAMS,
  seed: randomSeed(),
  activePreset: 'subtle',
  gifResult: null,
  isProcessing: false,
  progress: null,
  error: null,
}

/** 현재 설정과 같은 기본 프리셋 (없으면 null) */
export function detectPreset(params: ProcessingParams): PresetId | null {
  return PRESETS.find((p) => matchesPreset(params, p.params))?.id ?? null
}

/** 설정이 바뀌면 이전 결과는 현재 설정과 다르므로 비운다 (다운로드 = 항상 현재 설정) */
export function reducer(state: ExtendedAppState, action: Action): ExtendedAppState {
  switch (action.type) {
    case 'SET_IMAGE':
      return { ...state, imageFile: action.payload, gifResult: null, error: null }
    case 'SET_PARAMS': {
      const params = { ...state.params, ...action.payload }
      return { ...state, params, activePreset: detectPreset(params), gifResult: null }
    }
    case 'SET_PRESET': {
      const preset = PRESETS.find((p) => p.id === action.payload)
      if (!preset) return state
      return {
        ...state,
        activePreset: preset.id,
        params: { ...state.params, ...pickPresetParams(preset.params) },
        gifResult: null,
      }
    }
    case 'RESET':
      return {
        ...state,
        params: DEFAULT_PARAMS,
        activePreset: detectPreset(DEFAULT_PARAMS),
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
    activePreset: detectPreset(settings.params),
  }
}
