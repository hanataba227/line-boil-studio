import type { EffectParams, SavedPreset } from '../types'
import { PARAM_LIMITS } from '../constants/presets'

/** 손상되었거나 범위를 벗어난 항목은 버리고, 필요한 값만 남긴다 */
export function sanitizePresets(input: unknown): SavedPreset[] {
  if (!Array.isArray(input)) return []
  return input.flatMap((p) => {
    if (!p || typeof p.id !== 'string' || typeof p.name !== 'string' || !p.name.trim()) return []
    const params = {} as EffectParams
    for (const key of Object.keys(PARAM_LIMITS) as (keyof EffectParams)[]) {
      const { min, max } = PARAM_LIMITS[key]
      const v = p.params?.[key]
      if (typeof v !== 'number' || !Number.isFinite(v)) return []
      params[key] = Math.min(max, Math.max(min, v))
    }
    return [{ id: p.id, name: p.name.trim().slice(0, 40), params, createdAt: Number(p.createdAt) || Date.now() }]
  })
}

