import { AppState, ImageFile, ProcessingParams, GIFResult, PresetName } from '../types'
import { DEFAULT_PARAMS, PRESETS } from '../constants/presets'
import { randomSeed } from '../engine/rng'

// ─── State & Reducer ──────────────────────────────────────────────────────────

export type Action =
  | { type: 'SET_IMAGE'; payload: ImageFile }
  | { type: 'SET_PARAMS'; payload: Partial<ProcessingParams> }
  | { type: 'SET_PRESET'; payload: PresetName }
  | { type: 'REROLL' }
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
  activePreset: 'Subtle',
  gifResult: null,
  isProcessing: false,
  progress: null,
  error: null,
}

export function detectPreset(params: ProcessingParams): PresetName {
  for (const preset of PRESETS) {
    const p = preset.params
    if (
      p.frameCount === params.frameCount &&
      p.fps === params.fps &&
      p.strength === params.strength &&
      p.scale === params.scale &&
      p.blurRatio === params.blurRatio
    ) {
      return preset.name
    }
  }
  return 'Custom'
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
      if (action.payload === 'Custom') {
        return { ...state, activePreset: 'Custom' }
      }
      const preset = PRESETS.find((p) => p.name === action.payload)
      if (!preset) return state
      return {
        ...state,
        activePreset: action.payload,
        params: { ...state.params, ...preset.params },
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
