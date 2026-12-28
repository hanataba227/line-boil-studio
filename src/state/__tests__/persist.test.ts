import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { decodeSettings, encodeSettings, initialSettings, readLink, saveSettings, shareUrl, storedSettings, SETTINGS_KEY } from '../persist'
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
  })

  /** calc가 생기기 전에 공개한 버전이 만든 링크 */
  const OLD_BOLD = '#v=1&f=3&fps=8&st=2&sc=16&bl=0.1&ls=0.6&pad=0&sty=j&lo=0&fmt=GIF&os=1&bg=w&ac=0&seed=2s'

  it('예전 링크는 예전 계산. 저장하고 다시 열어도 그대로다', () => {
    const first = initialSettings(OLD_BOLD, 42)
    expect(first.params).toEqual({ ...LINK_DEFAULTS, strength: 2, scale: 16, blurRatio: 0.1, lineVer: 2 })
    expect(first.params.calc).toBe(1)
    saveSettings(first)
    const again = initialSettings('', 42)
    expect(again.params).toEqual(first.params)
    expect(again.seed).toBe(first.seed)
  })

  it('링크에 빠진 값은 받는 사람의 저장된 설정과 상관없다 (시드 포함)', () => {
    const cut = '#v=1&f=5&st=2&lo=0'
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

describe('선을 찾는 방식 (lineVer)', () => {
  beforeEach(() => localStorage.clear())
  /** lv가 생기기 전 버전이 만든 글 */
  const before = (p: Partial<ProcessingParams>) =>
    encodeSettings({ params: { ...DEFAULT_PARAMS, ...p }, seed: 5 }).replace(/&lv=\d/, '')
  const read = (text: string) => readLink('#' + text)!.settings!.params
  const stored = (text: string) => {
    localStorage.setItem(SETTINGS_KEY, text)
    return storedSettings()!.params
  }
  const lineOnly = PRESETS.find((p) => p.id === 'line-only')!

  it('늘 적고, lo 바로 앞에 있다', () => {
    for (const lineVer of [1, 2] as const) {
      const text = encodeSettings({ params: { ...custom, lineVer }, seed: 1 })
      expect(text).toContain(`&lv=${lineVer}&lo=1`)
      expect(read(text).lineVer).toBe(lineVer)
    }
  })

  it('예전 링크는 예전 방식이다. 선만 떨기가 꺼져 있으면 결과가 같으므로 새 방식으로 둔다', () => {
    expect(read(before({ lineOnly: true })).lineVer).toBe(1)
    expect(read(before(lineOnly.params)).lineVer).toBe(1)
    expect(read(before({ lineOnly: false })).lineVer).toBe(2)
    expect(read('v=1&f=3&lo=1').lineVer).toBe(1)
  })

  it('저장된 설정: 기본 프리셋은 새 방식으로, 직접 조절한 것은 예전 방식 그대로', () => {
    for (const id of ['line-only', 'text'])
      for (const params of Object.values(PRESETS.find((p) => p.id === id)!.levels)) {
        const now = stored(before(params))
        expect(now).toMatchObject(params)
        expect(findPreset(now)?.id).toBe(id)
      }
    const tuned = stored(before({ ...lineOnly.params, strength: 2.7 }))
    expect(tuned).toMatchObject({ lineVer: 1, calc: 2, strength: 2.7 })
    // 다시 저장하고 읽어도 그대로
    saveSettings({ params: tuned, seed: 1 })
    expect(storedSettings()!.params).toEqual(tuned)
    // 일부러 예전 방식을 고른 기본 프리셋을 새 방식으로 되돌리지 않는다
    saveSettings({ params: { ...DEFAULT_PARAMS, ...lineOnly.params, lineVer: 1 }, seed: 1 })
    expect(storedSettings()!.params.lineVer).toBe(1)
  })
})

describe('readLink', () => {
  const link = (p: ProcessingParams = custom, seed = 123456789) => '#' + encodeSettings({ params: p, seed })
  afterEach(() => vi.unstubAllGlobals())

  it('무늬 값은 여덟 자리로 맨 끝에 적고, 예전 버전으로 읽어도 같은 값이다', () => {
    for (const seed of [0, 1, 35, 123456789, 0xffffffff]) {
      const text = encodeSettings({ params: custom, seed })
      const tail = /&seed=(0[0-9a-z]{7})$/.exec(text)
      expect(tail).not.toBeNull()
      expect(parseInt(tail![1], 36) >>> 0).toBe(seed)
      expect(readLink('#' + text)).toMatchObject({ settings: { params: custom, seed }, problem: null })
    }
    expect(shareUrl({ params: custom, seed: 1 })).toMatch(/&seed=00000001$/)
  })

  it('설정 링크가 아니면 null', () => {
    for (const hash of ['', '#', '#guide', '#/guide', '#version=1']) expect(readLink(hash)).toBeNull()
  })

  it('#v= 뒤 어디서 잘라도 알아챈다. 끝에 다른 글자가 붙어도 같다', () => {
    for (const params of [custom, DEFAULT_PARAMS, START_PARAMS]) {
      const full = link(params)
      const afterLo = full.indexOf('&lo=') + 5
      for (let end = 3; end < full.length; end++) {
        for (const extra of ['', '.', '…', '...', ')', '"', '&']) {
          const got = readLink(full.slice(0, end) + extra)
          expect(got?.problem, `${end}${extra}`).toBeTruthy()
          if (end >= afterLo && ['', '&'].includes(extra)) expect(got).toMatchObject({ problem: 'tail', settings: { params: { strength: params.strength } } })
          if (end < afterLo) expect(got?.settings).toBeNull()
        }
      }
    }
  })

  it('온전한 링크 뒤에 글자가 붙어도 읽는다', () => {
    for (const extra of ['.', '…', '...', ')', '으로', 'abc', '&utm_source=x'])
      expect(readLink(link() + extra), extra).toMatchObject({ settings: { params: custom, seed: 123456789 }, problem: null })
  })

  it('예전 링크는 잘린 것이 아니다', () => {
    const old = link().replace(/seed=0*/, 'seed=')
    expect(readLink(old)).toMatchObject({ settings: { params: custom, seed: 123456789 }, problem: null })
    expect(readLink(old + '.')).toMatchObject({ settings: { seed: 123456789 }, problem: null })
    const noCalc = '#v=1&f=3&fps=8&st=2&sc=16&bl=0.1&ls=0.6&pad=0&sty=j&lo=0&fmt=GIF&os=1&bg=w&ac=0&seed=2s'
    expect(readLink(noCalc)).toMatchObject({ settings: { params: { calc: 1, strength: 2 }, seed: 100 }, problem: null })
  })

  it('떨림 값이 빠졌거나 읽을 수 없으면 적용할 설정이 없다', () => {
    expect(readLink(link().replace(/&/g, '&amp;'))).toMatchObject({ settings: null, problem: 'broken' })
    expect(readLink('#v=1')).toMatchObject({ settings: null, problem: 'broken' })
    for (const hash of ['#v=', '#v=2&f=3&lo=0&seed=00000001', '#v%3D1%26lo%3D0', '#v%3d1', '#V=1&lo=0'])
      expect(readLink(hash), hash).toMatchObject({ settings: null, problem: 'unreadable' })
  })

  it('MP4를 만들 수 없는 브라우저에서는 GIF로 읽는다', () => {
    const mp4 = { ...custom, outputFormat: 'MP4' as const }
    saveSettings({ params: mp4, seed: 1 })
    expect(readLink(link(mp4))).toMatchObject({ settings: { params: { outputFormat: 'GIF' } }, mp4ToGif: true })
    expect(storedSettings()).toMatchObject({ params: { outputFormat: 'GIF' }, mp4ToGif: true })
    vi.stubGlobal('VideoEncoder', class {})
    vi.stubGlobal('VideoFrame', class {})
    expect(readLink(link(mp4))).toMatchObject({ settings: { params: mp4 }, mp4ToGif: false })
    expect(storedSettings()).toMatchObject({ params: mp4, mp4ToGif: false })
    localStorage.clear()
  })

  it('잘림 검사는 링크에만 한다. 저장된 설정은 예전 그대로 읽는다', () => {
    localStorage.setItem(SETTINGS_KEY, encodeSettings({ params: custom, seed: 100 }).replace(/seed=0*/, 'seed=0'))
    expect(storedSettings()?.seed).toBe(100)
    localStorage.clear()
    expect(storedSettings()).toBeNull()
  })
})
