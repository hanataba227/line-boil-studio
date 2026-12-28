import { describe, it, expect } from 'vitest'
import { DEFAULT_PARAMS, PARAM_LIMITS, PRESETS, STRENGTH_LEVELS, frameKey, matchesPreset, noiseKey } from '../presets'
import type { PresetParams } from '../../types'

describe('기본 프리셋', () => {
  it('모든 단계가 슬라이더 범위와 간격에 맞고, 약 < 중 < 강이다', () => {
    for (const p of PRESETS) {
      expect(p.params).toBe(p.levels[p.recommended])
      for (const level of STRENGTH_LEVELS) {
        for (const key of Object.keys(PARAM_LIMITS) as (keyof typeof PARAM_LIMITS)[]) {
          const { min, max, step } = PARAM_LIMITS[key]
          const v = p.levels[level][key]
          expect(v).toBeGreaterThanOrEqual(min)
          expect(v).toBeLessThanOrEqual(max)
          expect(Math.abs((v - min) / step - Math.round((v - min) / step))).toBeLessThan(1e-6)
        }
      }
      expect(p.levels.low.strength).toBeLessThan(p.levels.mid.strength)
      expect(p.levels.mid.strength).toBeLessThan(p.levels.high.strength)
    }
  })

  it('기본값은 섬세하게의 추천 단계와 같다', () => {
    expect(matchesPreset(DEFAULT_PARAMS, PRESETS[0].params)).toBe(true)
  })
})

describe('noiseKey / frameKey', () => {
  const base: PresetParams = { ...PRESETS[0].params, lineOnly: true }
  // [바꿀 값, 노이즈가 달라지는가, 프레임이 달라지는가]
  const cases: [Partial<PresetParams>, boolean, boolean][] = [
    [{ calc: 1 }, true, true],
    [{ frameCount: 4 }, true, true],
    [{ scale: 64 }, true, true],
    [{ blurRatio: 0.2 }, true, true],
    [{ style: 'smooth' }, true, true],
    [{ strength: 2 }, false, true],
    [{ lineOnly: false }, false, true],
    [{ lineSensitivity: 0.3 }, false, true],
    [{ lineVer: 1 }, false, true],
    [{ fps: 12 }, false, false],
  ]
  it.each(cases)('%o', (change, noise, frame) => {
    const next = { ...base, ...change }
    expect(noiseKey(next) !== noiseKey(base)).toBe(noise)
    expect(frameKey(next) !== frameKey(base)).toBe(frame)
  })
  it('선만 떨기가 꺼져 있으면 민감도는 프레임에 영향이 없다', () => {
    const off = { ...base, lineOnly: false }
    expect(frameKey({ ...off, lineSensitivity: 0.3 })).toBe(frameKey(off))
  })
  it('모든 값을 빠짐없이 다룬다', () => {
    expect(new Set(cases.map(([c]) => Object.keys(c)[0]))).toEqual(new Set(Object.keys(base)))
  })
})
