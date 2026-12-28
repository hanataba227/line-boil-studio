import { useState } from 'react'
import { describe, it, expect, vi } from 'vitest'
import { createEvent, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Button } from '../ui/Button'
import { Choice } from '../ui/Choice'
import { Range } from '../ui/Range'
import { Tabs } from '../ui/Tabs'

describe('ui 부품', () => {
  it('Choice: 화살표 키로 옮겨 다니며 고른다', async () => {
    function Demo() {
      const [v, setV] = useState('b')
      return (
        <Choice
          name="demo"
          label="고르기"
          value={v}
          options={[
            { value: 'a', label: '가' },
            { value: 'b', label: '나', name: '나 (추천)' },
            { value: 'c', label: '다' },
          ]}
          onChange={setV}
        />
      )
    }
    render(<Demo />)
    const user = userEvent.setup()
    await user.tab()
    expect(screen.getByRole('radio', { name: '나 (추천)' })).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('radio', { name: '다' })).toBeChecked()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('radio', { name: '가' })).toBeChecked()
  })

  it('Range: 이름, 읽어 주는 값, 바뀐 숫자', () => {
    const onChange = vi.fn()
    render(<Range label="속도" value={8} limits={{ min: 1, max: 24, step: 1 }} text="1초에 8장" onChange={onChange} />)
    const slider = screen.getByRole('slider', { name: '속도' })
    expect(slider).toHaveAttribute('aria-valuetext', '1초에 8장')
    fireEvent.change(slider, { target: { value: '12' } })
    expect(onChange).toHaveBeenCalledWith(12)
  })

  describe('Range: 손가락', () => {
    // jsdom의 PointerEvent에는 pointerType과 좌표가 없어 직접 넣는다
    const finger = (el: Element, type: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel', clientX = 100, clientY = 100) =>
      fireEvent(
        el,
        Object.defineProperties(createEvent[type](el), { pointerType: { value: 'touch' }, clientX: { value: clientX }, clientY: { value: clientY } }),
      )
    const setup = () => {
      const onChange = vi.fn()
      render(<Range label="속도" value={8} limits={{ min: 1, max: 24, step: 1 }} text="8" onChange={onChange} />)
      const slider = screen.getByRole<HTMLInputElement>('slider')
      finger(slider, 'pointerDown')
      fireEvent.change(slider, { target: { value: '20' } })
      return { onChange, slider }
    }

    it('화면을 미는 동작이면 값을 바꾸지 않는다', () => {
      const { onChange, slider } = setup()
      // 비스듬히 밀어도 마찬가지
      finger(slider, 'pointerMove', 111, 40)
      finger(slider, 'pointerCancel')
      expect(slider.value).toBe('8')
      fireEvent.change(slider, { target: { value: '21' } })
      fireEvent.touchEnd(slider)
      expect(onChange).not.toHaveBeenCalled()
      fireEvent.change(slider, { target: { value: '9' } })
      expect(onChange).toHaveBeenCalledWith(9)
    })

    it('톡 누르고 떼면 바뀐다', () => {
      const { onChange, slider } = setup()
      expect(onChange).not.toHaveBeenCalled()
      finger(slider, 'pointerUp')
      expect(onChange).toHaveBeenCalledWith(20)
    })

    it('옆으로 끌면 그때부터 바로 바뀐다', () => {
      const { onChange, slider } = setup()
      finger(slider, 'pointerMove', 120)
      expect(onChange).toHaveBeenLastCalledWith(20)
      fireEvent.change(slider, { target: { value: '22' } })
      expect(onChange).toHaveBeenLastCalledWith(22)
    })
  })

  it('Tabs: 화살표·Home·End, aria-selected, 한 번에 하나만 Tab으로 들어간다', async () => {
    function Demo() {
      const [v, setV] = useState('a')
      return (
        <Tabs
          label="묶음"
          value={v}
          tabs={[
            { value: 'a', label: '가' },
            { value: 'b', label: '나' },
            { value: 'c', label: '다' },
          ]}
          onChange={setV}
        >
          내용 {v}
        </Tabs>
      )
    }
    render(<Demo />)
    const user = userEvent.setup()
    await user.tab()
    await user.keyboard('{ArrowLeft}')
    const last = screen.getByRole('tab', { name: '다' })
    expect(last).toHaveFocus()
    expect(last).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel', { name: '다' })).toHaveTextContent('내용 c')
    await user.keyboard('{Home}')
    expect(screen.getByRole('tab', { name: '가' })).toHaveFocus()
    await user.keyboard('{End}')
    expect(last).toHaveFocus()
    expect(screen.getAllByRole('tab').filter((t) => t.tabIndex === 0)).toEqual([last])
  })

  it('Button: 막혀 있어도 포커스를 받고, 누르면 아무 일도 없다', () => {
    const onClick = vi.fn()
    render(
      <Button look="plain" blocked onClick={onClick}>
        섞기
      </Button>,
    )
    const b = screen.getByRole('button', { name: '섞기' })
    b.focus()
    expect(b).toHaveFocus()
    fireEvent.click(b)
    expect(onClick).not.toHaveBeenCalled()
  })
})
