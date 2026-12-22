import type { Preset, PresetParams, ProcessingParams } from '../types'

/** 기본 프리셋 — 이름·설명은 i18n(t.presets[id]), 출력 설정은 담지 않는다 */
const JITTER = { style: 'jitter', lineOnly: false, lineSensitivity: 0.6 } as const

export const PRESETS: Preset[] = [
  { id: 'subtle', params: { frameCount: 3, fps: 8, strength: 1.0, scale: 32, blurRatio: 0.02, ...JITTER } },
  { id: 'soft', params: { frameCount: 3, fps: 8, strength: 1.0, scale: 32, blurRatio: 0.1, ...JITTER } },
  { id: 'bold', params: { frameCount: 3, fps: 8, strength: 2.0, scale: 16, blurRatio: 0.1, ...JITTER } },
  {
    id: 'line-only',
    params: { frameCount: 3, fps: 8, strength: 1.2, scale: 24, blurRatio: 0.04, ...JITTER, lineOnly: true },
  },
  {
    id: 'flow',
    params: { frameCount: 8, fps: 12, strength: 1.0, scale: 32, blurRatio: 0.08, ...JITTER, style: 'smooth' },
  },
  {
    id: 'text',
    params: {
      frameCount: 3,
      fps: 6,
      strength: 0.6,
      scale: 12,
      blurRatio: 0.05,
      ...JITTER,
      lineOnly: true,
      lineSensitivity: 0.5,
    },
  },
  { id: 'rough', params: { frameCount: 4, fps: 10, strength: 3.0, scale: 8, blurRatio: 0.02, ...JITTER } },
]

/** 프리셋에 담기는 키 */
export const PRESET_KEYS = [
  'frameCount',
  'fps',
  'strength',
  'scale',
  'blurRatio',
  'style',
  'lineOnly',
  'lineSensitivity',
] as const satisfies readonly (keyof PresetParams)[]

export function pickPresetParams(p: PresetParams): PresetParams {
  const { frameCount, fps, strength, scale, blurRatio, style, lineOnly, lineSensitivity } = p
  return { frameCount, fps, strength, scale, blurRatio, style, lineOnly, lineSensitivity }
}

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6

/** 현재 설정이 프리셋과 같은가 (선만 떨기가 꺼져 있으면 민감도는 비교하지 않는다) */
export function matchesPreset(params: PresetParams, preset: PresetParams): boolean {
  return (
    params.frameCount === preset.frameCount &&
    params.fps === preset.fps &&
    near(params.strength, preset.strength) &&
    params.scale === preset.scale &&
    near(params.blurRatio, preset.blurRatio) &&
    params.style === preset.style &&
    params.lineOnly === preset.lineOnly &&
    (!preset.lineOnly || near(params.lineSensitivity, preset.lineSensitivity))
  )
}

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
  backgroundColor: '#f5efe4',
  canvasRatio: 'original',
  canvasFit: 'pad',
  canvasSize: 'sns',
  padding: 0,
  apngCompact: false,
  spriteLayout: 'grid',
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
