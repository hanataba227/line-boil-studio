import type { AppState, ImageFile, ProcessingParams, SavedFile, PresetId, StrengthLevel } from '../types'
import { PRESETS, START_PARAMS, findPreset, modernize, pickPresetParams } from '../constants/presets'
import { randomSeed } from '../engine/rng'
import type { Settings } from './persist'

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
  /** 받은 링크나 저장해 둔 설정. 설정과 무늬를 한 번에 바꾼다 */
  | { type: 'APPLY'; payload: Settings }
  | { type: 'RESET' }
  /** 떨지 않을 곳을 고쳤다. 칠한 것 자체는 state/hold-mask.ts에 있다 */
  | { type: 'HOLD_CHANGED' }
  | { type: 'START' }
  | { type: 'PROGRESS'; payload: number }
  | { type: 'DONE'; payload: SavedFile }
  | { type: 'STOP' }
  /** stays: 만들기가 끝나도 남긴다. 화면이 왜 바뀌었는지 알리는 안내에 쓴다 */
  | { type: 'SET_ERROR'; payload: string | null; stays?: boolean }

export interface ExtendedAppState extends AppState {
  error: string | null
  errorStays: boolean
}

/** 현재 설정과 같은 기본 프리셋·단계 (없으면 null) */
function active(params: ProcessingParams): Pick<AppState, 'activePreset' | 'activeLevel'> {
  const found = findPreset(params)
  return { activePreset: found?.id ?? null, activeLevel: found?.level ?? null }
}

export const initialState: ExtendedAppState = {
  imageFile: null,
  params: START_PARAMS,
  seed: randomSeed(),
  ...active(START_PARAMS),
  file: null,
  isProcessing: false,
  progress: null,
  error: null,
  errorStays: false,
}

/** 그림·설정·무늬가 바뀌면 만들어 둔 파일은 화면과 다르므로 비운다. 지난 오류도 함께 지운다 */
export function reducer(state: ExtendedAppState, action: Action): ExtendedAppState {
  switch (action.type) {
    case 'SET_IMAGE':
      return { ...state, imageFile: action.payload, file: null, error: null, isProcessing: false, progress: null }
    case 'SET_PARAMS': {
      const params = { ...state.params, ...action.payload }
      return { ...state, params, ...active(params), file: null, error: null }
    }
    case 'MODERNIZE': {
      const params = modernize(state.params)
      return { ...state, params, ...active(params), file: null, error: null }
    }
    case 'SET_PRESET': {
      const preset = PRESETS.find((p) => p.id === action.payload)
      if (!preset) return state
      return {
        ...state,
        activePreset: preset.id,
        activeLevel: action.level ?? preset.recommended,
        params: { ...state.params, ...pickPresetParams(preset.levels[action.level ?? preset.recommended]) },
        file: null,
        error: null,
      }
    }
    case 'APPLY': {
      const { params, seed } = action.payload
      return { ...state, params, ...active(params), seed, file: null, error: null }
    }
    case 'RESET':
      return {
        ...state,
        params: START_PARAMS,
        ...active(START_PARAMS),
        seed: randomSeed(),
        file: null,
        error: null,
      }
    case 'HOLD_CHANGED':
      return state.file || state.error ? { ...state, file: null, error: null } : state
    case 'REROLL':
      return { ...state, seed: randomSeed(), file: null, error: null }
    case 'SET_SEED':
      if (action.payload === state.seed) return state
      return { ...state, seed: action.payload >>> 0, file: null, error: null }
    case 'START':
      return { ...state, isProcessing: true, progress: 0, error: null }
    case 'PROGRESS':
      return { ...state, progress: action.payload }
    case 'DONE':
      return { ...state, isProcessing: false, progress: null, file: action.payload, error: state.errorStays ? state.error : null }
    case 'STOP':
      return { ...state, isProcessing: false, progress: null, error: state.errorStays ? state.error : null }
    case 'SET_ERROR':
      if (action.payload === state.error) return state
      return { ...state, error: action.payload, errorStays: action.stays ?? false }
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
