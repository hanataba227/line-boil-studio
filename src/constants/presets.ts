import type { LineVersion, Preset, PresetId, PresetParams, ProcessingParams, StrengthLevel } from '../types'

export const STRENGTH_LEVELS: readonly StrengthLevel[] = ['low', 'mid', 'high']

/** 단계마다 [변형 강도, 변형 규모]. 나머지 값은 같다 */
type LevelValues = Record<StrengthLevel, [strength: number, scale: number]>

function preset(
  id: PresetId,
  recommended: StrengthLevel,
  values: LevelValues,
  rest: Pick<PresetParams, 'blurRatio'> & Partial<PresetParams>,
): Preset {
  const at = (level: StrengthLevel): PresetParams => ({
    frameCount: 3,
    fps: 8,
    style: 'jitter',
    lineOnly: false,
    lineSensitivity: 0.6,
    lineVer: 2,
    calc: 2,
    ...rest,
    strength: values[level][0],
    scale: values[level][1],
  })
  const levels = { low: at('low'), mid: at('mid'), high: at('high') }
  return { id, recommended, levels, params: levels[recommended] }
}

/** 기본 프리셋 — 이름·설명은 i18n(t.presets[id]), 출력 설정은 담지 않는다 */
export const PRESETS: Preset[] = [
  preset('subtle', 'mid', { low: [0.5, 16], mid: [1.0, 32], high: [1.9, 32] }, { blurRatio: 0.02 }),
  preset('soft', 'mid', { low: [0.5, 16], mid: [1.0, 32], high: [2.1, 32] }, { blurRatio: 0.1 }),
  preset('bold', 'high', { low: [1.0, 8], mid: [2.0, 16], high: [5.0, 16] }, { blurRatio: 0.1 }),
  preset('line-only', 'mid', { low: [0.6, 12], mid: [1.2, 24], high: [3.2, 24] }, { blurRatio: 0.04, lineOnly: true }),
  preset(
    'flow',
    'high',
    { low: [0.5, 16], mid: [1.0, 32], high: [3.4, 32] },
    { blurRatio: 0.08, frameCount: 8, fps: 12, style: 'smooth' },
  ),
  preset(
    'text',
    'mid',
    { low: [0.3, 8], mid: [0.6, 12], high: [2.3, 12] },
    { blurRatio: 0.05, fps: 6, lineOnly: true, lineSensitivity: 0.5 },
  ),
  preset('rough', 'mid', { low: [1.5, 4], mid: [3.0, 8], high: [5.0, 8] }, { blurRatio: 0.02, frameCount: 4, fps: 10 }),
]

/** 프리셋에 담기는 값만 고른다 */
export function pickPresetParams(p: PresetParams): PresetParams {
  const { frameCount, fps, strength, scale, blurRatio, style, lineOnly, lineSensitivity, lineVer, calc } = p
  return { frameCount, fps, strength, scale, blurRatio, style, lineOnly, lineSensitivity, lineVer, calc }
}

/** 저장된 값의 선 찾는 방식. 적혀 있지 않으면 예전 방식이고, 선만 떨기가 꺼져 있으면 나중에 켤 때를 위해 새 방식이다 */
export function lineVerOf(lineOnly: boolean, saved: LineVersion | undefined): LineVersion {
  return lineOnly ? (saved ?? 1) : 2
}

/** 선 지도가 있어야 그릴 수 있는 설정인가 */
export const needsLineMap = (p: Pick<PresetParams, 'lineOnly' | 'lineVer'>) => p.lineOnly && p.lineVer === 2

/** 노이즈 필드가 달라지는 값 (강도·선만 떨기는 필드를 다시 만들지 않아도 된다) */
export function noiseKey(p: PresetParams): string {
  return [p.calc, p.frameCount, p.scale, p.blurRatio, p.style].join(',')
}

/** 프레임 모양이 달라지는 값 (fps는 재생 속도라 제외, 선 찾는 방식과 민감도는 선만 떨기일 때만) */
export function frameKey(p: PresetParams): string {
  return [noiseKey(p), p.strength, p.lineOnly ? `${p.lineVer}:${p.lineSensitivity}` : '-'].join(',')
}

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6

/** 현재 설정이 프리셋과 같은가 (선만 떨기가 꺼져 있으면 선 찾는 방식과 민감도는 비교하지 않는다) */
export function matchesPreset(params: PresetParams, preset: PresetParams): boolean {
  return (
    params.calc === preset.calc &&
    params.frameCount === preset.frameCount &&
    params.fps === preset.fps &&
    near(params.strength, preset.strength) &&
    params.scale === preset.scale &&
    near(params.blurRatio, preset.blurRatio) &&
    params.style === preset.style &&
    params.lineOnly === preset.lineOnly &&
    (!preset.lineOnly || (params.lineVer === preset.lineVer && near(params.lineSensitivity, preset.lineSensitivity)))
  )
}

/** 현재 설정과 같은 기본 프리셋과 세기 단계 */
export function findPreset(params: PresetParams): { id: PresetId; level: StrengthLevel } | null {
  for (const p of PRESETS) {
    const level = STRENGTH_LEVELS.find((l) => matchesPreset(params, p.levels[l]))
    if (level) return { id: p.id, level }
  }
  return null
}

/** calc 1일 때의 기본 프리셋 3종 */
const CALC1_PRESETS: { id: PresetId; strength: number; scale: number; blurRatio: number }[] = [
  { id: 'subtle', strength: 1.0, scale: 32, blurRatio: 0.02 },
  { id: 'soft', strength: 1.0, scale: 32, blurRatio: 0.1 },
  { id: 'bold', strength: 2.0, scale: 16, blurRatio: 0.1 },
]

/** calc 1 설정 → 지금의 기본 프리셋 (예전 기본 프리셋과 값이 같을 때만) */
export function modernPreset(params: PresetParams): PresetParams | null {
  const old = CALC1_PRESETS.find(({ strength, scale, blurRatio }) =>
    matchesPreset(
      { ...params, calc: 1 },
      { frameCount: 3, fps: 8, strength, scale, blurRatio, style: 'jitter', lineOnly: false, lineSensitivity: 0.6, lineVer: 2, calc: 1 },
    ),
  )
  return old ? PRESETS.find((p) => p.id === old.id)!.params : null
}

/** 예전 계산 설정을 새 계산으로 (선 찾는 방식도 함께). 예전 기본 프리셋이면 그 프리셋의 지금 값을 쓴다 */
export function modernize<T extends PresetParams>(params: T): T {
  if (params.calc === 2) return params
  return { ...params, calc: 2, lineVer: 2, ...modernPreset(params) }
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
  lineVer: 2,
  calc: 2,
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

/** 처음 온 사람과 "처음 설정으로"에 쓰는 설정. 무엇을 하는 도구인지 바로 보이게 센 떨림으로 시작한다 */
export const START_PARAMS: ProcessingParams = { ...DEFAULT_PARAMS, ...PRESETS.find((p) => p.id === 'bold')!.params }

/**
 * 설정 링크에 없는 값을 채우는 고정값. 나중에 DEFAULT_PARAMS를 바꿔도 예전 링크의 결과가 달라지지 않게
 * 따로 두며, 바꾸지 않는다. (calc가 없는 링크는 예전 계산, lv가 없는 링크는 예전 선 찾기)
 */
export const LINK_DEFAULTS: ProcessingParams = {
  frameCount: 3,
  fps: 8,
  strength: 1.0,
  scale: 32,
  blurRatio: 0.02,
  style: 'jitter',
  lineOnly: false,
  lineSensitivity: 0.6,
  lineVer: 1,
  calc: 1,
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

/** 링크에 시드가 없을 때(주소 끝이 잘린 경우) 누구에게나 같은 패턴이 나오게 */
export const LINK_SEED = 1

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

/** 실시간 미리보기 최대 변 길이(px). CPU는 프레임을 통째로 메모리에 들고 있어 낮게 둔다 */
export const PREVIEW_PX = {
  gpu: { fit: 1024, zoom: 2048 },
  cpu: { fit: 640, zoom: 1024 },
} as const
