import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { PresetList, Strength } from '../PresetList'
import { PRESETS } from '../../constants/presets'

const strength = (extra: Partial<Parameters<typeof Strength>[0]> = {}) => {
  const h = { onLevel: vi.fn(), onModernize: vi.fn() }
  render(<Strength active="bold" level="high" mine={null} old={false} {...h} {...extra} />)
  return h
}

describe('PresetList', () => {
  it('떨림 7종을 이름과 설명으로 보여 주고, 고르면 id를 알린다', () => {
    const onSelect = vi.fn()
    render(<PresetList active="soft" playing={false} onSelect={onSelect} />)
    expect(screen.getAllByRole('radio')).toHaveLength(PRESETS.length)
    expect(screen.getByRole('radio', { name: '부드럽게, 채색 일러스트' })).toBeChecked()
    fireEvent.click(screen.getByRole('radio', { name: '강하게, 강조 효과' }))
    expect(onSelect).toHaveBeenCalledWith('bold')
  })

  it('직접 조절했으면 아무것도 고르지 않은 상태다', () => {
    render(<PresetList active={null} playing={false} onSelect={() => {}} />)
    for (const r of screen.getAllByRole('radio')) expect(r).not.toBeChecked()
  })
})

describe('Strength', () => {
  it('약·중·강과 추천을 보여 주고, 읽어 주는 이름에도 추천이 들어간다', () => {
    const h = strength()
    expect(screen.getAllByRole('radio').map((r) => r.closest('label')?.textContent)).toEqual(['약', '중', '강'])
    expect(screen.getByText('추천 강')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: '강 (추천)' })).toBeChecked()
    fireEvent.click(screen.getByRole('radio', { name: '약' }))
    expect(h.onLevel).toHaveBeenCalledWith('low')
  })

  it('고른 떨림이 없으면 직접 조절 또는 내 프리셋 이름', () => {
    strength({ active: null, level: null })
    expect(screen.getByText('직접 조절한 떨림이에요.')).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })

  it('내 프리셋과 같으면 그 이름', () => {
    strength({ active: null, level: null, mine: '인스타용' })
    expect(screen.getByText('내 프리셋 · 인스타용')).toBeInTheDocument()
    expect(screen.queryByText('직접 조절한 떨림이에요.')).not.toBeInTheDocument()
  })

  it('예전 계산이면 안내와 바꾸기 버튼, 내 프리셋 이름도 함께', () => {
    const h = strength({ active: null, level: null, mine: '예전 것', old: true })
    expect(screen.getByText('내 프리셋 · 예전 것')).toBeInTheDocument()
    expect(screen.getByText(/예전 방식으로 계산한 설정/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '새 방식으로 바꾸기' }))
    expect(h.onModernize).toHaveBeenCalled()
  })
})
