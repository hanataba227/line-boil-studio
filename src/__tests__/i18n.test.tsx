import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { LangContext } from '../i18n'
import { ko } from '../i18n/ko'
import { en } from '../i18n/en'
import { ja } from '../i18n/ja'
import { guides } from '../i18n/guide'
import { pages } from '../i18n/pages'
import { LANGS, langHome } from '../langs'
import { errorDetail } from '../utils/error-detail'
import { Faq, Guide } from '../components/GuideSection'
import { PresetList } from '../components/PresetList'
import WobbleTab from '../components/settings/WobbleTab'
import { SAMPLES } from '../samples'
import { DEFAULT_PARAMS, PRESETS } from '../constants/presets'

/** 두 객체의 키 구조가 같은지 (함수·값 타입 포함) */
function shape(o: unknown): unknown {
  if (o && typeof o === 'object' && !Array.isArray(o)) {
    return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, shape(v)]))
  }
  return Array.isArray(o) ? o.map(shape) : typeof o
}

describe('i18n', () => {
  it.each([en, ja])('$lang 사전은 한국어 사전과 같은 구조다', (dict) => {
    expect(shape(dict)).toEqual(shape(ko))
    expect(shape(guides[dict.lang])).toEqual(shape(guides.ko))
    expect(shape(pages[dict.lang])).toEqual(shape(pages.ko))
  })

  it('첫 화면 사이의 상대 주소', () => {
    expect(LANGS.map((l) => langHome('ko', l.id))).toEqual(['./', './en/', './jp/'])
    expect(LANGS.map((l) => langHome('ja', l.id))).toEqual(['../', '../en/', '../jp/'])
  })

  it('엔진 오류: 코드는 화면의 언어로 바꾸고, 한국어 내부 오류는 다른 언어에 내보내지 않는다', () => {
    expect(errorDetail(ja, 'IMAGE_LOAD')).toBe(ja.errors.IMAGE_LOAD)
    expect(errorDetail(en, 'WORKER: Uncaught RangeError')).toBe(en.errors.WORKER)
    expect(errorDetail(ja, '선 지도가 없습니다.')).toBe(ja.errors.UNKNOWN)
    expect(errorDetail(ko, '선 지도가 없습니다.')).toBe('선 지도가 없습니다.')
    expect(errorDetail(en, 'boom')).toBe('boom')
  })

  it.each([en, ja])('LangContext=$lang이면 그 언어로 렌더링된다', (dict) => {
    const guide = guides[dict.lang]
    const { container } = render(
      <LangContext.Provider value={dict.lang}>
        <PresetList active="text" playing={false} onSelect={() => {}} />
        <WobbleTab params={DEFAULT_PARAMS} image={SAMPLES[0].image} onChange={() => {}} />
        <Guide />
        <Faq />
      </LangContext.Provider>,
    )
    expect(screen.getByRole('radio', { name: new RegExp(`^${dict.presets.text.name}`) })).toBeChecked()
    expect(screen.getByRole('slider', { name: dict.params.fps })).toBeInTheDocument()
    expect(screen.getByText(guide.faq[0][0])).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: guide.tabs.keys })).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/[가-힣]/)
  })

  it('모든 기본 프리셋에 세 언어의 이름과 설명이 있다', () => {
    for (const { id } of PRESETS) {
      for (const dict of [ko, en, ja]) {
        expect(dict.presets[id].name.trim()).not.toBe('')
        expect(dict.presets[id].desc.trim()).not.toBe('')
      }
    }
  })
})
