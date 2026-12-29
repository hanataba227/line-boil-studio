import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { LangContext, type Lang } from '../../i18n'
import { pages, pagesEn, pagesKo } from '../../i18n/pages'
import software from '../../assets/licenses.json'
import Page, { type PageId } from '../Page'

const show = (id: PageId, lang: Lang = 'ko') =>
  render(
    <LangContext.Provider value={lang}>
      <Page id={id} />
    </LangContext.Provider>,
  )
/** 본문 안의 링크 (머리말과 꼬리말에도 같은 이름의 링크가 있다) */
const link = (name: string | RegExp) => within(screen.getByRole('main')).getByRole('link', { name })
const BASE = import.meta.env.BASE_URL

describe('안내 페이지', () => {
  it('개인정보 처리방침: 수집하지 않는다는 것과 저장하는 곳, 문의할 곳을 적는다', () => {
    show('privacy')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('개인정보 처리방침')
    expect(screen.getByText(pagesKo.privacy.lead)).toBeInTheDocument()
    for (const title of ['그림과 만든 파일', '브라우저에 저장하는 정보', '방문 통계', '호스팅', '문의', '방침 변경'])
      expect(screen.getByRole('heading', { level: 2, name: title })).toBeInTheDocument()
    // 통계를 켜지 않은 빌드
    expect(screen.getByText('방문 통계를 수집하지 않습니다.')).toBeInTheDocument()
    expect(link('깃허브 저장소의 이슈')).toHaveAttribute('href', expect.stringMatching(/github\.com\/.+\/issues$/))
    expect(link('GitHub 개인정보 처리방침')).toHaveAttribute('target', '_blank')
  })

  it('라이선스: 함께 배포하는 것을 표로 보여 주고 전문으로 이어 준다', () => {
    show('licenses')
    const rows = within(screen.getByRole('table')).getAllByRole('row')
    expect(rows).toHaveLength(software.length + 1)
    expect(rows[1]).toHaveTextContent('react')
    expect(screen.getByRole('row', { name: /^mediabunny/ })).toHaveTextContent('MPL-2.0')
    expect(link('licenses.txt')).toHaveAttribute('href', `${BASE}licenses.txt`)
  })

  it('사이트맵: 모든 페이지로 가는 링크가 있고, 영어 페이지는 영어 주소로 간다', () => {
    const first = show('sitemap')
    expect(link('개인정보 처리방침')).toHaveAttribute('href', `${BASE}privacy/`)
    expect(link('자주 묻는 질문')).toHaveAttribute('href', `${BASE}#faq`)
    expect(within(screen.getByRole('main')).getAllByRole('link')).toHaveLength(9)
    first.unmount()
    show('sitemap', 'en')
    expect(link('Privacy policy')).toHaveAttribute('href', `${BASE}en/privacy/`)
    expect(link('Line Boil Studio home')).toHaveAttribute('href', `${BASE}en/`)
    expect(link('日本語')).toHaveAttribute('href', `${BASE}jp/`)
    // 한국어 페이지로 가는 링크 하나만 한국어다
    expect(screen.getByRole('main').textContent?.replace('한국어', '')).not.toMatch(/[가-힣]/)
  })

  it('머리말의 언어 링크는 같은 페이지의 다른 언어로 간다', () => {
    show('privacy')
    expect(within(screen.getByRole('banner')).getByRole('link', { name: 'English' })).toHaveAttribute('href', `${BASE}en/privacy/`)
    expect(within(screen.getByRole('banner')).getByRole('link', { name: '日本語' })).toHaveAttribute('href', `${BASE}jp/privacy/`)
    expect(within(screen.getByRole('banner')).queryByRole('link', { name: '한국어' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('banner')).getByRole('link', { name: 'Line Boil Studio' })).toHaveAttribute('href', BASE)
  })

  it('없는 주소: 세 언어로 알리고 첫 화면으로 보낸다', () => {
    show('not-found')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(pagesKo.notFound.title)
    expect(link(pagesKo.notFound.home)).toHaveAttribute('href', BASE)
    expect(link(pagesEn.notFound.home)).toHaveAttribute('href', `${BASE}en/`)
    expect(link(pages.ja.notFound.home)).toHaveAttribute('href', `${BASE}jp/`)
  })
})
