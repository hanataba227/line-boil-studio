import { describe, it, expect, vi, afterEach } from 'vitest'
import { evenDims, supportsMp4 } from '../mp4-dims'
import { mp4Loops, MP4_MIN_SECONDS } from '../mp4'
import { outputDims } from '../encoder'
import { DEFAULT_PARAMS } from '../../constants/presets'
import type { ImageFile } from '../../types'

describe('MP4 (C7)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('H.264용 짝수 크기', () => {
    expect(evenDims(101, 57)).toEqual({ w: 100, h: 56 })
    expect(evenDims(100, 56)).toEqual({ w: 100, h: 56 })
    expect(evenDims(1, 1)).toEqual({ w: 2, h: 2 })
  })

  it('짧은 루프는 최소 길이가 되도록 반복', () => {
    expect(mp4Loops(3, 8)).toBe(8) // 3프레임 × 8 = 24프레임 = 3초
    expect((mp4Loops(3, 8) * 3) / 8).toBeGreaterThanOrEqual(MP4_MIN_SECONDS)
    expect(mp4Loops(12, 1)).toBe(1)
  })

  it('MP4면 출력 크기를 짝수로 맞춘다', () => {
    const img: ImageFile = { name: 'a', width: 101, height: 75, dpi: null, dataUrl: '', format: 'PNG' }
    expect(outputDims(img, { ...DEFAULT_PARAMS, outputFormat: 'MP4' })).toMatchObject({ fullW: 100, fullH: 74 })
    expect(outputDims(img, DEFAULT_PARAMS)).toMatchObject({ fullW: 101, fullH: 75 })
  })

  it('WebCodecs가 있을 때만 지원', () => {
    expect(supportsMp4()).toBe(false)
    vi.stubGlobal('VideoEncoder', class {})
    vi.stubGlobal('VideoFrame', class {})
    expect(supportsMp4()).toBe(true)
  })
})
