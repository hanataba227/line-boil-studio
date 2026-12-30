import { describe, it, expect } from 'vitest'
import { PRESETS, START_PARAMS } from '../presets'
import { PURPOSES, byteLimit, findPurpose, fitPurpose, kakaoSeconds, lineTiming, speedTag, stickerStrength, type PurposeId } from '../purposes'

const using = (id: PurposeId, more = {}) => ({ ...START_PARAMS, ...PURPOSES.find((p) => p.id === id)!.params, ...more })

describe('용도', () => {
  it('처음 설정은 "기본"이다', () => {
    expect(findPurpose(START_PARAMS)).toBe('default')
  })

  it('고른 용도가 그대로 표시된다 (묶음이 서로 다르다)', () => {
    for (const { id, params } of PURPOSES) expect(findPurpose({ ...START_PARAMS, ...params })).toBe(id)
  })

  it('다른 용도의 값이나 예전 값이 남지 않는다', () => {
    const odd = { ...START_PARAMS, canvasFit: 'crop', canvasSize: 'image', outputScale: 0.25 } as const
    for (const { id, params } of PURPOSES) {
      const p = { ...odd, ...params }
      expect(p).toMatchObject({ canvasFit: 'pad', canvasSize: id === 'discord' || id === 'kakao' ? 'image' : 'sns' })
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

describe('스티커 규격', () => {
  const speeds = Array.from({ length: 24 }, (_, i) => i + 1)

  it('LINE: 어떤 속도를 골라도 5~20장이고, 한 번이 정수 초이고, 반복까지 합쳐 4초다', () => {
    for (const speed of speeds) {
      const { fps, frameCount, loops } = lineTiming(speed)
      expect(frameCount).toBeGreaterThanOrEqual(5)
      expect(frameCount).toBeLessThanOrEqual(20)
      expect([1, 2, 3, 4]).toContain(frameCount / fps)
      expect((frameCount / fps) * loops).toBe(4)
      expect(Math.abs(fps - speed)).toBeLessThanOrEqual(speed > 20 ? speed - 20 : 1)
    }
  })

  it('Discord: 느리고 장수가 많아도 5초를 넘지 않고, 고른 장수는 지킨다', () => {
    for (const fps of speeds) {
      const fit = fitPurpose(using('discord', { fps, frameCount: 12 }))
      expect(fit.frameCount).toBe(12)
      expect(fit.frameCount / fit.fps).toBeLessThanOrEqual(5)
    }
    expect(fitPurpose(using('discord', { fps: 8, frameCount: 3 })).fps).toBe(8)
  })

  it('카카오: 24장 이하이고, 장면 시간은 0.05초부터 0.01초 단위이고, 한 번이 1초쯤이거나 더 길다', () => {
    for (const fps of speeds)
      for (const frameCount of [2, 3, 8, 12]) {
        const fit = fitPurpose(using('kakao', { fps, frameCount }))
        const seconds = kakaoSeconds(fit.fps)
        expect(fit.frameCount).toBeGreaterThanOrEqual(frameCount)
        expect(fit.frameCount).toBeLessThanOrEqual(24)
        expect(seconds).toBeGreaterThanOrEqual(0.05)
        expect(seconds).toBeLessThanOrEqual(2)
        expect(String(seconds)).toMatch(/^\d(\.\d{1,2})?$/)
        expect(fit.frameCount * seconds).toBeGreaterThan(0.9)
        // 맞추기 전 속도로 물어도 같은 시간을 안내한다
        expect(kakaoSeconds(fps)).toBe(seconds)
      }
    expect(kakaoSeconds(8)).toBe(0.13)
    expect(kakaoSeconds(10)).toBe(0.1)
  })

  it('PNG 묶음의 이름에는 다른 프로그램에서 맞출 속도를 적는다', () => {
    expect(speedTag(using('editor', { fps: 8 }))).toBe('_8fps')
    expect(speedTag(using('kakao', { fps: 8 }))).toBe('_0.13s')
    expect(speedTag(using('line', { fps: 8 }))).toBe('')
  })

  it('맞춘 설정은 투명하고, 용도가 그대로다', () => {
    for (const id of ['line', 'discord', 'kakao'] as const) {
      const fit = fitPurpose(using(id, { background: 'color', apngCompact: true }))
      expect(fit).toMatchObject({ background: 'transparent', apngCompact: false })
      expect(findPurpose(fit)).toBe(id)
    }
  })

  it('작은 크기에서도 보이게 약한 떨림일수록 더 키운다. 순서는 그대로이고 가장 센 것은 그대로다', () => {
    const all = Array.from({ length: 50 }, (_, i) => (i + 1) / 10)
    for (const [i, s] of all.entries()) {
      expect(stickerStrength(s)).toBeGreaterThanOrEqual(s)
      expect(stickerStrength(s)).toBeLessThanOrEqual(5)
      if (i > 0) {
        expect(stickerStrength(s)).toBeGreaterThan(stickerStrength(all[i - 1]))
        expect(stickerStrength(s) / s).toBeLessThan(stickerStrength(all[i - 1]) / all[i - 1])
      }
    }
    expect(stickerStrength(5)).toBe(5)
    // 추천 세기는 짧은 변이 270px인 스티커에서 평균 0.4px 이상 움직인다
    for (const { id, params } of PRESETS) {
      for (const place of ['line', 'discord', 'kakao'] as const) expect((fitPurpose(using(place, params)).strength * 270) / 1080, id).toBeGreaterThan(0.4)
      expect(fitPurpose(using('x', params)).strength).toBe(params.strength)
    }
  })

  it('다른 용도의 설정은 건드리지 않는다', () => {
    for (const id of ['default', 'x', 'instagram', 'reels', 'editor'] as const) {
      const p = using(id)
      expect(fitPurpose(p)).toBe(p)
    }
  })

  it('한도가 있는 곳', () => {
    expect(PURPOSES.map(({ id }) => byteLimit(using(id)))).toEqual([
      undefined, 5_000_000, undefined, undefined, 1_000_000, 512_000, undefined, undefined,
    ])
  })
})
