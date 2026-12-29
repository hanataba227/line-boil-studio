import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { LangContext } from '../i18n'
import { ko } from '../i18n/ko'
import { en } from '../i18n/en'
import { guideEn, guideKo } from '../i18n/guide'
import { pagesEn, pagesKo } from '../i18n/pages'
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
  it('영어 사전은 한국어 사전과 같은 구조다', () => {
    expect(shape(en)).toEqual(shape(ko))
    expect(shape(guideEn)).toEqual(shape(guideKo))
    expect(shape(pagesEn)).toEqual(shape(pagesKo))
  })

  it('LangContext=en이면 영어로 렌더링된다', () => {
    const { container } = render(
      <LangContext.Provider value="en">
        <PresetList active="text" playing={false} onSelect={() => {}} />
        <WobbleTab params={DEFAULT_PARAMS} image={SAMPLES[0].image} onChange={() => {}} />
        <Guide />
        <Faq />
      </LangContext.Provider>,
    )
    expect(screen.getByRole('radio', { name: new RegExp(`^${en.presets.text.name}`) })).toBeChecked()
    expect(screen.getByRole('slider', { name: 'Speed' })).toBeInTheDocument()
    expect(screen.getByText(guideEn.faq[0][0])).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: guideEn.tabs.keys })).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/[가-힣]/)
  })

  it('모든 기본 프리셋에 한국어·영어 이름과 설명이 있다', () => {
    for (const { id } of PRESETS) {
      for (const dict of [ko, en]) {
        expect(dict.presets[id].name.trim()).not.toBe('')
        expect(dict.presets[id].desc.trim()).not.toBe('')
      }
    }
  })
})
