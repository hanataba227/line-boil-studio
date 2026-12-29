import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { Faq, Guide } from '../GuideSection'
import { PRESETS } from '../../constants/presets'
import { ko } from '../../i18n/ko'
import { guideKo } from '../../i18n/guide'

const offline = vi.hoisted(() => ({ ready: false }))
vi.mock('../../hooks/useOfflineReady', () => ({ useOfflineReady: () => offline.ready }))

const tab = (name: string) => screen.getByRole('tab', { name })

describe('자세한 사용법과 단축키', () => {
  it('묶음 셋 가운데 하나만 보이고, 처음에는 기능별 사용법이다', () => {
    const { container } = render(<Guide />)
    expect(screen.getByRole('heading', { level: 2, name: guideKo.title })).toBeInTheDocument()
    expect(tab(guideKo.tabs.tips)).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText(guideKo.tips[2][0])).toBeVisible()
    expect(screen.getByText('Space')).not.toBeVisible()
    fireEvent.click(tab(guideKo.tabs.keys))
    expect(screen.getByText('Space')).toBeVisible()
    expect(screen.getByText(guideKo.tips[2][0])).not.toBeVisible()
    // 예시 사진과 GIF는 첫 화면의 샘플이 대신한다
    expect(container.querySelector('img')).toBeNull()
  })

  it('보이지 않는 묶음도 문서에 있어 페이지에서 찾을 수 있다', () => {
    const { container } = render(<Guide />)
    for (const [title] of guideKo.tips) expect(container).toHaveTextContent(title)
    for (const [where, keys] of guideKo.keyGroups) {
      expect(container).toHaveTextContent(where)
      for (const [key] of keys) expect(container).toHaveTextContent(key)
    }
    expect(container).toHaveTextContent(guideKo.presetsTitle)
  })

  it('단축키는 쓰는 곳별로 나누고, 버튼 이름과 같은 말을 쓴다', () => {
    render(<Guide />)
    fireEvent.click(tab(guideKo.tabs.keys))
    expect(guideKo.keyGroups.map(([where]) => where)).toEqual(['기본 화면', '칠하는 창'])
    expect(screen.getByText('Space').nextElementSibling).toHaveTextContent(`${ko.stage.pause}, ${ko.stage.play}`)
    expect(screen.getByText('R').nextElementSibling).toHaveTextContent(ko.stage.reroll)
  })

  it('떨림 표는 실제 값을 쓰고, 설정 표에는 예전 이름도 적는다', () => {
    render(<Guide />)
    fireEvent.click(tab(guideKo.tabs.settings))
    const presets = screen.getByRole('region', { name: guideKo.presetsTitle })
    for (const { id, params } of PRESETS) {
      const row = within(presets).getByRole('row', { name: new RegExp('^' + ko.presets[id].name) })
      expect(row).toHaveTextContent(params.strength.toFixed(1))
      expect(row).toHaveTextContent(params.blurRatio.toFixed(2))
    }
    const params = screen.getByRole('region', { name: guideKo.paramsTitle })
    for (const old of ['변형 강도', '변형 규모', '블러 강도', 'FPS', '프레임 수', '떨림 방식'])
      expect(params).toHaveTextContent(old)
    // 넓은 표는 키보드로도 옆으로 밀 수 있다
    expect(presets).toHaveAttribute('tabindex', '0')
  })
})

describe('자주 묻는 질문', () => {
  it('질문이 모두 보이고 답은 접혀 있다', () => {
    render(<Faq />)
    expect(screen.getByRole('heading', { level: 2, name: guideKo.faqTitle })).toBeInTheDocument()
    expect(guideKo.faq).toHaveLength(7)
    for (const [q] of guideKo.faq) {
      expect(screen.getByText(q)).toBeVisible()
      expect(screen.getByText(q).closest('details')).not.toHaveAttribute('open')
    }
  })

  it('인터넷을 끊어 보라는 말은 끊어도 되는 때에만 나온다', () => {
    const { rerender } = render(<Faq />)
    expect(screen.queryByText(/인터넷을 끊어/)).not.toBeInTheDocument()
    offline.ready = true
    rerender(<Faq />)
    expect(screen.getByText(/인터넷을 끊어/)).toHaveTextContent(`${guideKo.faq[0][1]} ${guideKo.offline}`)
    offline.ready = false
    // 통계를 켜지 않은 빌드에는 통계 이야기가 없다
    expect(screen.queryByText(/방문 수/)).not.toBeInTheDocument()
  })
})
