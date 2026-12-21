import { Preset, ProcessingParams } from '../types'

export const PRESETS: Preset[] = [
  {
    name: 'Subtle',
    label: 'Subtle (섬세)',
    params: {
      frameCount: 3,
      fps: 8,
      strength: 1.0,
      scale: 32,
      blurRatio: 0.02,
    },
  },
  {
    name: 'Soft',
    label: 'Soft (부드러움)',
    params: {
      frameCount: 3,
      fps: 8,
      strength: 1.0,
      scale: 32,
      blurRatio: 0.10,
    },
  },
  {
    name: 'Bold',
    label: 'Bold (역동적)',
    params: {
      frameCount: 3,
      fps: 8,
      strength: 2.0,
      scale: 16,
      blurRatio: 0.10,
    },
  },
]

export const DEFAULT_PARAMS: ProcessingParams = {
  frameCount: 3,
  fps: 8,
  strength: 1.0,
  scale: 32,
  blurRatio: 0.02,
  style: 'jitter',
  lineOnly: false,
  lineSensitivity: 0.6,
  outputFormat: 'GIF',
  outputScale: 1,
  background: 'white',
  padding: 0,
  apngCompact: false,
}

/** 파라미터 허용 범위 (슬라이더·검증 공용) */
export const PARAM_LIMITS = {
  frameCount: { min: 2, max: 12, step: 1 },
  fps: { min: 1, max: 24, step: 1 },
  strength: { min: 0.1, max: 5.0, step: 0.1 },
  scale: { min: 4, max: 64, step: 4 },
  blurRatio: { min: 0.01, max: 0.2, step: 0.01 },
} as const

export const PADDING_LIMITS = { min: 0, max: 128, step: 4 } as const
export const LINE_SENSITIVITY_LIMITS = { min: 0.1, max: 0.9, step: 0.05 } as const

/** 출력 최대 변 길이(px) */
export const MAX_OUTPUT_PX = 4096

/** 실시간 미리보기 최대 변 길이(px) */
export const PREVIEW_MAX_PX = 480
