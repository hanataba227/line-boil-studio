import type { BoilStyle, PresetParams, SavedPreset } from '../types'
import { DEFAULT_PARAMS, LINE_SENSITIVITY_LIMITS, PARAM_LIMITS, lineVerOf } from '../constants/presets'

const clamp = (v: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, v))

/**
 * 손상되었거나 범위를 벗어난 항목은 버리고, 필요한 값만 남긴다.
 * 효과 값 5개는 필수. 떨림 방식·선만 떨기는 v1 파일에 없으므로 없거나 잘못되면 기본값을 쓴다.
 */
export function sanitizePresets(input: unknown): SavedPreset[] {
  if (!Array.isArray(input)) return []
  return input.flatMap((p) => {
    if (!p || typeof p.id !== 'string' || typeof p.name !== 'string' || !p.name.trim()) return []
    const raw = p.params ?? {}
    const effect = {} as Record<keyof typeof PARAM_LIMITS, number>
    for (const key of Object.keys(PARAM_LIMITS) as (keyof typeof PARAM_LIMITS)[]) {
      const v = raw[key]
      if (typeof v !== 'number' || !Number.isFinite(v)) return []
      effect[key] = clamp(v, PARAM_LIMITS[key])
    }
    const style: BoilStyle = raw.style === 'smooth' || raw.style === 'jitter' ? raw.style : DEFAULT_PARAMS.style
    const lineOnly = typeof raw.lineOnly === 'boolean' ? raw.lineOnly : DEFAULT_PARAMS.lineOnly
    const lineSensitivity =
      typeof raw.lineSensitivity === 'number' && Number.isFinite(raw.lineSensitivity)
        ? clamp(raw.lineSensitivity, LINE_SENSITIVITY_LIMITS)
        : DEFAULT_PARAMS.lineSensitivity
    // calc와 lineVer가 없으면 예전 프리셋 — 결과가 달라지지 않게 예전 방식을 쓴다
    const calc = raw.calc === 2 ? 2 : 1
    const lineVer = lineVerOf(lineOnly, raw.lineVer === 2 ? 2 : 1)
    const params: PresetParams = { ...effect, style, lineOnly, lineSensitivity, lineVer, calc }
    return [{ id: p.id, name: p.name.trim().slice(0, 40), params, createdAt: Number(p.createdAt) || Date.now() }]
  })
}

/** 내 프리셋 저장 위치 (localStorage) */
export const CUSTOM_PRESETS_KEY = 'line-boil-studio-custom-presets'

export function loadCustomPresets(): SavedPreset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_PRESETS_KEY)
    return raw ? sanitizePresets(JSON.parse(raw)) : []
  } catch {
    return []
  }
}

export function saveCustomPresets(presets: SavedPreset[]): void {
  localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(presets))
}
