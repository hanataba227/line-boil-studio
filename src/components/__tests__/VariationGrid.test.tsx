import { describe, it, expect, vi } from 'vitest'
import { act, render, screen, fireEvent, within } from '@testing-library/react'
import VariationGrid from '../VariationGrid'
import { DEFAULT_PARAMS } from '../../constants/presets'
import { initialVariations, presetCells, variationReducer, type VariationState } from '../../state/variations'
import type { ImageFile } from '../../types'

const img: ImageFile = { name: 'a', width: 400, height: 300, dpi: null, dataUrl: 'data:x', format: 'PNG' }
const seedState = (count: 4 | 6 | 9 = 4): VariationState => {
  let s = variationReducer(initialVariations, { type: 'OPEN', currentSeed: 7, seeds: [1, 2, 3, 4, 5, 6, 8, 9, 10], custom: [] })
  if (count !== 4) s = variationReducer(s, { type: 'SET_COUNT', count, seeds: [11, 12, 13, 14, 15] })
  return s
}

function setup(state: VariationState, extra: Partial<Parameters<typeof VariationGrid>[0]> = {}) {
  const handlers = {
    onApply: vi.fn(),
    onToggleSelect: vi.fn(),
    onMode: vi.fn(),
    onCount: vi.fn(),
    onReshuffle: vi.fn(),
    onNewPattern: vi.fn(),
    onDownload: vi.fn(),
  }
  render(
    <VariationGrid
      imageFile={img}
      params={DEFAULT_PARAMS}
      seed={7}
      state={state}
      frames={{}}
      playing
      busy={false}
      {...handlers}
      {...extra}
    />,
  )
  return handlers
}

describe('VariationGrid', () => {
  it('칸 수만큼 보여 주고, 지금 설정과 같은 칸에 "현재" 표시', () => {
    setup(seedState(6))
    const cells = screen.getAllByRole('listitem')
    expect(cells).toHaveLength(6)
    expect(within(cells[0]).getByText('현재')).toBeInTheDocument()
    expect(within(cells[1]).queryByText('현재')).not.toBeInTheDocument()
  })

  it('칸을 누르면 그 칸 순서로 적용 콜백', () => {
    const h = setup(seedState())
    fireEvent.click(screen.getByRole('button', { name: '패턴 2 적용' }))
    expect(h.onApply).toHaveBeenCalledWith(1)
  })

  it('길게 누르면 원본을 보여 주고, 손을 떼도 적용하지 않는다', () => {
    vi.useFakeTimers()
    try {
      const h = setup(seedState())
      const btn = screen.getByRole('button', { name: '패턴 3 적용' })
      fireEvent.pointerDown(btn)
      act(() => vi.advanceTimersByTime(400))
      expect(screen.getByAltText('원본 비교')).toBeInTheDocument()
      fireEvent.pointerUp(btn)
      fireEvent.click(btn)
      expect(h.onApply).not.toHaveBeenCalled()
      expect(screen.queryByAltText('원본 비교')).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('체크로 선택하고, 고른 칸이 없으면 받기 버튼이 꺼진다', () => {
    const s = seedState()
    const h = setup(s)
    expect(screen.getByRole('button', { name: '받을 칸을 고르세요' })).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox', { name: '패턴 2 선택' }))
    expect(h.onToggleSelect).toHaveBeenCalledWith(s.cells[1].key)
  })

  it('고른 칸 수를 받기 버튼에 보여 주고 누르면 받기 콜백', () => {
    let s = seedState()
    s = variationReducer(s, { type: 'TOGGLE_SELECT', key: s.cells[0].key })
    s = variationReducer(s, { type: 'TOGGLE_SELECT', key: s.cells[2].key })
    const h = setup(s)
    fireEvent.click(screen.getByRole('button', { name: '선택한 2개 받기' }))
    expect(h.onDownload).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '🎲 선택 안 한 것 새로 섞기' }))
    expect(h.onReshuffle).toHaveBeenCalled()
  })

  it('생성 중에는 받기·새로 섞기를 막는다', () => {
    let s = seedState()
    s = variationReducer(s, { type: 'TOGGLE_SELECT', key: s.cells[0].key })
    setup(s, { busy: true })
    expect(screen.getByRole('button', { name: '선택한 1개 받기' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '🎲 선택 안 한 것 새로 섞기' })).toBeDisabled()
  })

  it('방식·개수 바꾸기', () => {
    const h = setup(seedState())
    fireEvent.click(screen.getByRole('radio', { name: '프리셋 비교' }))
    expect(h.onMode).toHaveBeenCalledWith('preset')
    fireEvent.click(screen.getByRole('radio', { name: '9' }))
    expect(h.onCount).toHaveBeenCalledWith(9)
  })

  it('프리셋 비교: 칸 아래 프리셋 이름, 개수 선택 대신 패턴 바꾸기', () => {
    const state: VariationState = {
      ...initialVariations,
      open: true,
      mode: 'preset',
      cells: presetCells([{ id: 'm', name: '내 거친 선', createdAt: 1, params: { ...DEFAULT_PARAMS } }], 7),
    }
    const h = setup(state)
    expect(screen.getAllByRole('listitem')).toHaveLength(8)
    expect(screen.getByText('섬세하게')).toBeInTheDocument()
    expect(screen.getByText('내 거친 선')).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: '칸 개수' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '🎲 패턴 바꾸기' }))
    expect(h.onNewPattern).toHaveBeenCalled()
  })
})
