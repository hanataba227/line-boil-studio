import { describe, it, expect } from 'vitest'
import { mulberry32 } from '../rng'
import { generateFrames, scaleEffect } from '../frames'
import { runFrameJob } from '../frame-client'
import UPNG from 'upng-js'

function makeImage(w: number, h: number, alpha = 255): ImageData {
  const img = new ImageData(w, h)
  for (let i = 0; i < w * h; i++) {
    // 세로 줄무늬 (변위가 눈에 보이도록)
    const v = (i % w) % 4 < 2 ? 0 : 255
    img.data.set([v, v, v, alpha], i * 4)
  }
  return img
}

const effect = { frameCount: 3, strength: 2, scale: 8, blurRatio: 0.05 }

describe('mulberry32', () => {
  it('같은 시드는 같은 수열', () => {
    const a = mulberry32(42)
    const b = mulberry32(42)
    for (let i = 0; i < 10; i++) expect(a()).toBe(b())
  })
  it('값은 [0, 1) 범위', () => {
    const r = mulberry32(1)
    for (let i = 0; i < 1000; i++) {
      const v = r()
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })
})

describe('generateFrames', () => {
  it('frameCount 만큼 같은 크기의 프레임을 만든다', () => {
    const frames = generateFrames(makeImage(32, 24), effect, 7)
    expect(frames).toHaveLength(3)
    frames.forEach((f) => {
      expect(f.width).toBe(32)
      expect(f.height).toBe(24)
    })
  })

  it('같은 시드 → 같은 결과, 다른 시드 → 다른 결과', () => {
    const src = makeImage(32, 24)
    const a = generateFrames(src, effect, 7)
    const b = generateFrames(src, effect, 7)
    const c = generateFrames(src, effect, 8)
    expect(Array.from(a[1].data)).toEqual(Array.from(b[1].data))
    expect(Array.from(a[1].data)).not.toEqual(Array.from(c[1].data))
  })

  it('프레임끼리는 서로 다르다 (떨림)', () => {
    const [f0, f1] = generateFrames(makeImage(32, 24), effect, 3)
    expect(Array.from(f0.data)).not.toEqual(Array.from(f1.data))
  })

  it('진행 콜백을 프레임마다 호출한다', () => {
    const calls: number[] = []
    generateFrames(makeImage(16, 16), effect, 1, (d) => calls.push(d))
    expect(calls).toEqual([1, 2, 3])
  })

  it('완전 투명 영역은 투명으로 유지된다', () => {
    const frames = generateFrames(makeImage(16, 16, 0), effect, 1)
    expect(frames[0].data.every((v, i) => i % 4 !== 3 || v === 0)).toBe(true)
  })

  it('원본 ImageData를 변경하지 않는다', () => {
    const src = makeImage(16, 16, 128)
    const before = Array.from(src.data)
    generateFrames(src, effect, 1)
    expect(Array.from(src.data)).toEqual(before)
  })
})

describe('scaleEffect', () => {
  it('scale, strength만 배율 적용', () => {
    expect(scaleEffect(effect, 0.5)).toEqual({ frameCount: 3, strength: 1, scale: 4, blurRatio: 0.05 })
  })
})

describe('runFrameJob (Worker 없는 환경 → 인라인 실행)', () => {
  it('프레임을 돌려주고 원본 버퍼는 유지된다', async () => {
    const src = makeImage(16, 16)
    const res = await runFrameJob(src, effect, 5)
    expect('frames' in res && res.frames).toHaveLength(3)
    expect(src.data.length).toBe(16 * 16 * 4)
  })

  it('APNG 인코딩 결과는 PNG 시그니처로 시작한다', async () => {
    const res = await runFrameJob(makeImage(16, 16), effect, 5, { apngFps: 8 })
    expect('apng' in res).toBe(true)
    if ('apng' in res) {
      const sig = Array.from(new Uint8Array(res.apng).slice(0, 8))
      expect(sig).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
    }
  })

  it('APNG를 디코딩하면 생성한 프레임과 픽셀 단위로 같다 (반투명 포함)', async () => {
    // 왼쪽 절반 반투명, 오른쪽 절반 완전 투명
    const src = makeImage(16, 16)
    for (let i = 0; i < 16 * 16; i++) src.data[i * 4 + 3] = i % 16 < 8 ? 160 : 0
    const expected = generateFrames(src, effect, 9)
    const res = await runFrameJob(src, effect, 9, { apngFps: 8 })
    if (!('apng' in res)) throw new Error('no apng')
    const decoded = UPNG.toRGBA8(UPNG.decode(res.apng)).map((b) => new Uint8Array(b))
    expect(decoded).toHaveLength(3)
    decoded.forEach((frame, i) => {
      const exp = expected[i].data
      for (let p = 0; p < exp.length; p += 4) {
        // 완전 투명 픽셀은 RGB가 의미 없으므로 알파만 비교
        if (exp[p + 3] === 0) expect(frame[p + 3]).toBe(0)
        else expect(Array.from(frame.slice(p, p + 4))).toEqual(Array.from(exp.slice(p, p + 4)))
      }
    })
  })

  it('이미 취소된 signal이면 AbortError로 거부된다', async () => {
    const ctrl = new AbortController()
    ctrl.abort()
    await expect(runFrameJob(makeImage(8, 8), effect, 1, { signal: ctrl.signal })).rejects.toThrow(
      '취소',
    )
  })
})
