import { describe, it, expect } from 'vitest'
import { START_PARAMS } from '../presets'
import { PURPOSES, findPurpose } from '../purposes'

describe('용도', () => {
  it('처음 설정은 "기본"이다', () => {
    expect(findPurpose(START_PARAMS)).toBe('default')
  })

  it('고른 용도가 그대로 표시된다 (다섯 묶음이 서로 다르다)', () => {
    for (const { id, params } of PURPOSES) expect(findPurpose({ ...START_PARAMS, ...params })).toBe(id)
  })

  it('다른 용도의 값이나 예전 값이 남지 않는다', () => {
    const odd = { ...START_PARAMS, canvasFit: 'crop', canvasSize: 'image', outputScale: 0.25 } as const
    for (const { params } of PURPOSES) {
      const p = { ...odd, ...params }
      expect(p).toMatchObject({ canvasFit: 'pad', canvasSize: 'sns' })
      expect(p.outputScale).not.toBe(0.25)
    }
  })

  it('효력이 있는 값이 달라지면 풀리고, 효력이 없는 값은 보지 않는다', () => {
    const reels = { ...START_PARAMS, ...PURPOSES.find((p) => p.id === 'reels')!.params }
    expect(findPurpose({ ...reels, canvasRatio: '1:1' })).toBeNull()
    expect(findPurpose({ ...reels, canvasFit: 'crop' })).toBeNull()
    expect(findPurpose({ ...reels, canvasSize: 'image' })).toBeNull()
    expect(findPurpose({ ...reels, outputScale: 0.5 })).toBe('reels')
    expect(findPurpose({ ...START_PARAMS, canvasFit: 'crop', canvasSize: 'image' })).toBe('default')
    expect(findPurpose({ ...START_PARAMS, outputScale: 0.5 })).toBeNull()
    expect(findPurpose({ ...START_PARAMS, outputScale: 'print300' })).toBeNull()
  })

  it('배경과 여백은 건드리지 않고, 골라져 있는지 볼 때도 보지 않는다', () => {
    for (const { id, params } of PURPOSES) {
      expect(params).not.toHaveProperty('background')
      expect(params).not.toHaveProperty('padding')
      expect(findPurpose({ ...START_PARAMS, ...params, background: 'transparent', padding: 128 })).toBe(id)
    }
  })
})
