import { describe, it, expect, beforeEach } from 'vitest'
import { decodeSettings, encodeSettings, initialSettings, saveSettings, SETTINGS_KEY } from '../persist'
import { DEFAULT_PARAMS } from '../../constants/presets'
import type { ProcessingParams } from '../../types'

const custom: ProcessingParams = {
  ...DEFAULT_PARAMS,
  frameCount: 7,
  strength: 2.3,
  style: 'smooth',
  lineOnly: true,
  lineSensitivity: 0.45,
  outputFormat: 'APNG',
  outputScale: 'print300',
  background: 'color',
  backgroundColor: '#12abef',
  canvasRatio: '9:16',
  canvasFit: 'crop',
  canvasSize: 'image',
  padding: 24,
  apngCompact: true,
  spriteLayout: 'row',
}

describe('설정 직렬화', () => {
  it('인코딩 → 디코딩 왕복이 같다', () => {
    const decoded = decodeSettings(encodeSettings({ params: custom, seed: 123456789 }))
    expect(decoded?.params).toEqual(custom)
    expect(decoded?.seed).toBe(123456789)
  })

  it('프레임 형식(PNG 프레임·스프라이트)과 시트 배치도 왕복한다', () => {
    for (const outputFormat of ['PNG_SEQ', 'SPRITE'] as const) {
      const p = { ...custom, outputFormat }
      expect(decodeSettings(encodeSettings({ params: p, seed: 1 }))?.params).toEqual(p)
    }
    expect(decodeSettings('v=1&sl=x')?.params).not.toHaveProperty('spriteLayout')
  })

  it('범위를 벗어난 값은 잘라내고, 잘못된 값은 버린다', () => {
    const d = decodeSettings('v=1&f=99&st=abc&fmt=BMP&bg=x')
    expect(d?.params.frameCount).toBe(12)
    expect(d?.params).not.toHaveProperty('strength')
    expect(d?.params).not.toHaveProperty('outputFormat')
    expect(d?.params).not.toHaveProperty('background')
  })

  it('배경 세 가지가 왕복하고, 잘못된 색·비율은 버린다', () => {
    for (const background of ['white', 'transparent', 'color'] as const) {
      expect(decodeSettings(encodeSettings({ params: { ...custom, background }, seed: 1 }))?.params.background).toBe(background)
    }
    const d = decodeSettings('v=1&bg=c&bgc=red;x&cr=2:1&cf=z&cs=z')
    expect(d?.params).toEqual({ background: 'color' })
  })

  it('버전이 없으면 무시한다 (예전 #/guide 같은 해시)', () => {
    expect(decodeSettings('#/guide')).toBeNull()
  })
})

describe('initialSettings', () => {
  beforeEach(() => localStorage.clear())

  it('저장된 설정이 없으면 기본값', () => {
    const s = initialSettings('', 42)
    expect(s.params).toEqual(DEFAULT_PARAMS)
    expect(s.seed).toBe(42)
    expect(s.fromLink).toBe(false)
  })

  it('저장된 설정을 불러온다 (C2)', () => {
    saveSettings({ params: custom, seed: 7 })
    expect(localStorage.getItem(SETTINGS_KEY)).toBeTruthy()
    const s = initialSettings('', 42)
    expect(s.params).toEqual(custom)
    expect(s.seed).toBe(7)
  })

  it('공유 링크가 저장된 설정보다 우선한다 (C1)', () => {
    saveSettings({ params: custom, seed: 7 })
    const hash = '#' + encodeSettings({ params: { ...DEFAULT_PARAMS, frameCount: 4 }, seed: 99 })
    const s = initialSettings(hash, 42)
    expect(s.params.frameCount).toBe(4)
    expect(s.params.lineOnly).toBe(false)
    expect(s.seed).toBe(99)
    expect(s.fromLink).toBe(true)
  })
})
