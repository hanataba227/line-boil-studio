import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { LangContext } from '../i18n'
import { ko } from '../i18n/ko'
import { en } from '../i18n/en'
import { guideEn, guideKo } from '../i18n/guide'
import GuideSection from '../components/GuideSection'
import ParameterSliders from '../components/ParameterSliders'
import { DEFAULT_PARAMS, PRESETS } from '../constants/presets'
import Sidebar from '../components/Sidebar'

/** 두 객체의 키 구조가 같은지 (함수·값 타입 포함) */
function shape(o: unknown): unknown {
  if (o && typeof o === 'object' && !Array.isArray(o)) {
    return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, shape(v)]))
  }
  return Array.isArray(o) ? o.map(shape) : typeof o
}

describe('i18n (D3)', () => {
  it('영어 사전은 한국어 사전과 같은 구조다', () => {
    expect(shape(en)).toEqual(shape(ko))
    expect(shape(guideEn)).toEqual(shape(guideKo))
  })

  it('LangContext=en이면 영어로 렌더링된다', () => {
    render(
      <LangContext.Provider value="en">
        <ParameterSliders params={DEFAULT_PARAMS} onChange={() => {}} />
        <GuideSection />
      </LangContext.Provider>,
    )
    expect(screen.getAllByText('Parameters', { selector: 'h2' }).length).toBe(2)
    expect(screen.getByText('Is my image uploaded to a server?')).toBeInTheDocument()
    expect(screen.queryByText('파라미터')).not.toBeInTheDocument()
  })

  it('모든 기본 프리셋에 한국어·영어 이름과 설명이 있다', () => {
    for (const { id } of PRESETS) {
      for (const dict of [ko, en]) {
        expect(dict.presets[id].name.trim()).not.toBe('')
        expect(dict.presets[id].desc.trim()).not.toBe('')
      }
    }
  })

  it('영어 페이지에서는 프리셋 이름·설명이 영어로 보인다', () => {
    render(
      <LangContext.Provider value="en">
        <Sidebar params={DEFAULT_PARAMS} activePreset="text" onPresetSelect={() => {}} />
      </LangContext.Provider>,
    )
    expect(screen.getByLabelText('Switch to Text & logo preset')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Only the lines move, fills stay still')).toBeInTheDocument()
    expect(screen.queryByText('섬세하게')).not.toBeInTheDocument()
  })
})
