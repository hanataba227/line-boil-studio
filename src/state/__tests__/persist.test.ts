import { describe, it, expect, beforeEach } from 'vitest'
import { decodeSettings, encodeSettings, initialSettings, saveSettings, SETTINGS_KEY } from '../persist'
import { DEFAULT_PARAMS, LINK_DEFAULTS, LINK_SEED, PRESETS, START_PARAMS, findPreset } from '../../constants/presets'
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

  it('calc는 1이어도 항상 적고, 없으면 없는 그대로 돌려준다', () => {
    for (const calc of [1, 2] as const) {
      const str = encodeSettings({ params: { ...custom, calc }, seed: 1 })
      expect(str).toContain(`calc=${calc}`)
      expect(decodeSettings(str)?.params.calc).toBe(calc)
    }
    expect(decodeSettings('v=1&f=3')?.params).not.toHaveProperty('calc')
    expect(decodeSettings('v=1&calc=9')?.params).not.toHaveProperty('calc')
  })

  it('버전이 없으면 무시한다 (예전 #/guide 같은 해시)', () => {
    expect(decodeSettings('#/guide')).toBeNull()
  })
})

describe('initialSettings', () => {
  beforeEach(() => localStorage.clear())

  it('저장된 설정이 없으면 처음 설정(강하게)', () => {
    const s = initialSettings('', 42)
    expect(s.params).toEqual(START_PARAMS)
    expect(findPreset(s.params)).toEqual({ id: 'bold', level: 'high' })
    expect(s.seed).toBe(42)
    expect(s.fromLink).toBe(false)
  })

  it('저장된 설정을 불러온다', () => {
    saveSettings({ params: custom, seed: 7 })
    expect(localStorage.getItem(SETTINGS_KEY)).toBeTruthy()
    const s = initialSettings('', 42)
    expect(s.params).toEqual(custom)
    expect(s.seed).toBe(7)
  })

  it('공유 링크가 저장된 설정보다 우선한다', () => {
    saveSettings({ params: custom, seed: 7 })
    const hash = '#' + encodeSettings({ params: { ...DEFAULT_PARAMS, frameCount: 4 }, seed: 99 })
    const s = initialSettings(hash, 42)
    expect(s.params.frameCount).toBe(4)
    expect(s.params.lineOnly).toBe(false)
    expect(s.seed).toBe(99)
    expect(s.fromLink).toBe(true)
  })

  /** calc가 생기기 전에 공개한 버전이 만든 링크 */
  const OLD_BOLD = '#v=1&f=3&fps=8&st=2&sc=16&bl=0.1&ls=0.6&pad=0&sty=j&lo=0&fmt=GIF&os=1&bg=w&ac=0&seed=2s'

  it('예전 링크는 예전 계산. 저장하고 다시 열어도 그대로다', () => {
    const first = initialSettings(OLD_BOLD, 42)
    expect(first.params).toEqual({ ...LINK_DEFAULTS, strength: 2, scale: 16, blurRatio: 0.1 })
    expect(first.params.calc).toBe(1)
    saveSettings(first)
    const again = initialSettings('', 42)
    expect(again.params).toEqual(first.params)
    expect(again.seed).toBe(first.seed)
  })

  it('링크에 빠진 값은 받는 사람의 저장된 설정과 상관없다 (시드 포함)', () => {
    const cut = '#v=1&f=5&st=2'
    const clean = initialSettings(cut, 42)
    saveSettings({ params: custom, seed: 7 })
    const mixed = initialSettings(cut, 99)
    expect(mixed).toEqual(clean)
    expect(mixed.seed).toBe(LINK_SEED)
  })

  it('calc가 없는 저장 설정: 예전 기본 프리셋이면 지금 값, 직접 조절한 값이면 예전 계산', () => {
    localStorage.setItem(SETTINGS_KEY, OLD_BOLD.slice(1).replace('fmt=GIF', 'fmt=APNG'))
    const bold = initialSettings('', 42)
    expect(bold.params).toMatchObject({ ...PRESETS.find((p) => p.id === 'bold')!.params, outputFormat: 'APNG' })
    expect(bold.seed).toBe(100)

    localStorage.setItem(SETTINGS_KEY, OLD_BOLD.slice(1).replace('st=2', 'st=3.3'))
    expect(initialSettings('', 42).params).toMatchObject({ calc: 1, strength: 3.3 })
  })
})
