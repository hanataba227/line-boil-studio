import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import ParameterSliders from '../ParameterSliders'
import { DEFAULT_PARAMS } from '../../constants/presets'

function setup(params = DEFAULT_PARAMS) {
  const onChange = vi.fn()
  const onReroll = vi.fn()
  const onCopyLink = vi.fn()
  render(<ParameterSliders params={params} onChange={onChange} onReroll={onReroll} onCopyLink={onCopyLink} />)
  return { onChange, onReroll, onCopyLink }
}

describe('ParameterSliders', () => {
  it('다시 섞기·설정 링크 복사 버튼이 동작한다', () => {
    const { onReroll, onCopyLink } = setup()
    fireEvent.click(screen.getByText(/다시 섞기/))
    fireEvent.click(screen.getByText(/설정 링크 복사/))
    expect(onReroll).toHaveBeenCalled()
    expect(onCopyLink).toHaveBeenCalled()
  })

  it('떨림 방식을 바꿀 수 있다', () => {
    const { onChange } = setup()
    expect(screen.getByRole('radio', { name: /끊어지게/ })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('radio', { name: /부드럽게/ }))
    expect(onChange).toHaveBeenCalledWith({ style: 'smooth' })
  })

  it('부드럽게 + 프레임이 적으면 안내한다', () => {
    setup({ ...DEFAULT_PARAMS, style: 'smooth', frameCount: 3 })
    expect(screen.getByText(/프레임 수 6 이상/)).toBeInTheDocument()
  })

  it('선만 떨기를 켜면 민감도 슬라이더가 나온다', () => {
    const { onChange } = setup()
    expect(screen.queryByLabelText('선 인식 민감도')).not.toBeInTheDocument()
    fireEvent.click(screen.getByLabelText(/선만 떨기/))
    expect(onChange).toHaveBeenCalledWith({ lineOnly: true })
  })

  it('민감도 변경', () => {
    const { onChange } = setup({ ...DEFAULT_PARAMS, lineOnly: true })
    fireEvent.change(screen.getByLabelText('선 인식 민감도'), { target: { value: '0.8' } })
    expect(onChange).toHaveBeenCalledWith({ lineSensitivity: 0.8 })
  })

  it('예전 계산을 쓰는 중일 때만 안내와 바꾸기 버튼이 나온다', () => {
    const onModernize = vi.fn()
    const { rerender } = render(<ParameterSliders params={DEFAULT_PARAMS} onChange={vi.fn()} onModernize={onModernize} />)
    expect(screen.queryByText('새 방식으로 바꾸기')).not.toBeInTheDocument()
    rerender(<ParameterSliders params={{ ...DEFAULT_PARAMS, calc: 1 }} onChange={vi.fn()} onModernize={onModernize} />)
    fireEvent.click(screen.getByText('새 방식으로 바꾸기'))
    expect(onModernize).toHaveBeenCalledTimes(1)
  })
})
