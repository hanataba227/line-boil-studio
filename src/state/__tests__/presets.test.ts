import { beforeEach, describe, it, expect } from 'vitest'
import { CUSTOM_PRESETS_KEY, loadCustomPresets, sanitizePresets } from '../presets'

const effect = { frameCount: 3, fps: 8, strength: 1, scale: 32, blurRatio: 0.02 }

describe('내 프리셋 읽기', () => {
  beforeEach(() => localStorage.clear())

  it('잘못된 항목은 버리고 범위 밖 값은 잘라낸다', () => {
    const out = sanitizePresets([
      { id: 'a', name: '좋음', params: { ...effect, frameCount: 99 } },
      { id: 'b', name: '깨짐', params: { fps: 8 } },
      { id: 'c', name: '  ', params: effect },
      null,
    ])
    expect(out).toHaveLength(1)
    expect(out[0].params.frameCount).toBe(12)
  })

  it('v1(효과 값만) 항목은 떨림 방식을 기본값으로 채우고 예전 계산으로 남긴다', () => {
    const [p] = sanitizePresets([{ id: 'a', name: 'v1', params: effect }])
    expect(p.params).toMatchObject({ style: 'jitter', lineOnly: false, lineSensitivity: 0.6, calc: 1 })
  })

  it('v2 떨림 방식은 유지하고, 잘못된 값은 기본값·범위로 고친다', () => {
    const [ok, bad] = sanitizePresets([
      { id: 'a', name: 'ok', params: { ...effect, style: 'smooth', lineOnly: true, lineSensitivity: 0.3 } },
      { id: 'b', name: 'bad', params: { ...effect, style: 'wavy', lineOnly: 'yes', lineSensitivity: 5 } },
    ])
    expect(ok.params).toMatchObject({ style: 'smooth', lineOnly: true, lineSensitivity: 0.3 })
    expect(bad.params).toMatchObject({ style: 'jitter', lineOnly: false, lineSensitivity: 0.9 })
  })

  it('선을 찾는 방식: 적혀 있지 않은 선만 떨기는 예전 방식으로 남긴다', () => {
    const ver = (params: object) => sanitizePresets([{ id: 'a', name: 'a', params: { ...effect, ...params } }])[0].params.lineVer
    expect(ver({ lineOnly: true })).toBe(1)
    expect(ver({ lineOnly: true, lineVer: 2 })).toBe(2)
    expect(ver({ lineOnly: true, lineVer: 9 })).toBe(1)
    expect(ver({})).toBe(2)
  })

  it('손상된 저장 내용은 무시한다', () => {
    localStorage.setItem(CUSTOM_PRESETS_KEY, '{깨짐')
    expect(loadCustomPresets()).toEqual([])
    localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify([{ id: 'x', name: '깨진 프리셋', params: { fps: 'abc' } }]))
    expect(loadCustomPresets()).toEqual([])
  })
})
