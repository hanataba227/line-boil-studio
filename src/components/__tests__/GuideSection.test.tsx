import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import GuideSection from '../GuideSection'
import { PRESETS } from '../../constants/presets'
import { ko } from '../../i18n/ko'
import { guideKo } from '../../i18n/guide'

const offline = vi.hoisted(() => ({ ready: false }))
vi.mock('../../hooks/useOfflineReady', () => ({ useOfflineReady: () => offline.ready }))

describe('GuideSection', () => {
  it('질문 3개가 바로 보이고, 자세한 사용법은 접혀 있다', () => {
    const { container } = render(<GuideSection open={false} onOpen={() => {}} />)
    expect(guideKo.quick).toHaveLength(3)
    for (const [q] of guideKo.quick) expect(screen.getByText(q)).toBeVisible()
    expect(screen.getByText(guideKo.more).closest('details')).not.toHaveAttribute('open')
    // 예시 사진과 GIF는 첫 화면의 샘플이 대신한다
    expect(container.querySelector('img')).toBeNull()
  })

  it('인터넷을 끊어 보라는 말은 끊어도 되는 때에만 나온다', () => {
    const { rerender } = render(<GuideSection open={false} onOpen={() => {}} />)
    expect(screen.queryByText(/인터넷을 끊어/)).not.toBeInTheDocument()
    offline.ready = true
    rerender(<GuideSection open={false} onOpen={() => {}} />)
    expect(screen.getByText(/인터넷을 끊어/)).toHaveTextContent(`${guideKo.quick[0][1]} ${guideKo.offline}`)
    offline.ready = false
    // 통계를 켜지 않은 빌드에는 통계 이야기가 없다
    expect(screen.queryByText(/방문 수/)).not.toBeInTheDocument()
  })

  it('밖에서 펼칠 수 있고, 누르면 알린다', () => {
    const onOpen = vi.fn()
    const { container } = render(<GuideSection open onOpen={onOpen} />)
    const more = screen.getByText(guideKo.more).closest('details')!
    expect(more).toHaveAttribute('open')
    more.open = false
    more.dispatchEvent(new Event('toggle'))
    expect(onOpen).toHaveBeenLastCalledWith(false)
    expect(container.querySelectorAll('h3')).toHaveLength(5)
  })

  it('떨림 표는 실제 값을 쓰고, 설정 표에는 예전 이름도 적는다', () => {
    render(<GuideSection open onOpen={() => {}} />)
    const presets = screen.getByRole('region', { name: guideKo.presetsTitle })
    for (const { id, params } of PRESETS) {
      const row = within(presets).getByRole('row', { name: new RegExp('^' + ko.presets[id].name) })
      expect(row).toHaveTextContent(params.strength.toFixed(1))
      expect(row).toHaveTextContent(params.blurRatio.toFixed(2))
    }
    const params = screen.getByRole('region', { name: guideKo.paramsTitle })
    for (const old of ['변형 강도', '변형 규모', '블러 강도', 'FPS', '프레임 수', '떨림 방식'])
      expect(params).toHaveTextContent(old)
  })

  it('넓은 표는 키보드로도 옆으로 밀 수 있다', () => {
    render(<GuideSection open onOpen={() => {}} />)
    expect(screen.getByRole('region', { name: guideKo.presetsTitle })).toHaveAttribute('tabindex', '0')
  })
})
