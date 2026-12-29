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
    onTogglePlay: vi.fn(),
    onClose: vi.fn(),
  }
  render(
    <VariationGrid
      image={img}
      params={DEFAULT_PARAMS}
      seed={7}
      state={state}
      frames={{}}
      playing
      showOriginal={false}
      busy={false}
      selectable
      {...handlers}
      {...extra}
    />,
  )
  return handlers
}

describe('VariationGrid', () => {
  it('칸 수만큼 보여 주고, 지금 설정과 같은 칸에 "지금" 표시', () => {
    setup(seedState(6))
    const cells = screen.getAllByRole('listitem')
    expect(cells).toHaveLength(6)
    expect(within(cells[0]).getByRole('button')).toHaveAttribute('aria-current', 'true')
    expect(within(cells[0]).getByText('무늬 1 (지금)')).toBeInTheDocument()
    expect(within(cells[1]).getByRole('button')).not.toHaveAttribute('aria-current')
  })

  it('키보드로 원본을 보는 동안 모든 칸이 원본이다', () => {
    setup(seedState(), { showOriginal: true })
    expect(screen.getAllByAltText('원본 그림')).toHaveLength(4)
  })

  it('칸을 누르면 그 칸 순서로 적용 콜백', () => {
    const h = setup(seedState())
    fireEvent.click(screen.getByRole('button', { name: '무늬 2 고르기' }))
    expect(h.onApply).toHaveBeenCalledWith(1)
  })

  it('길게 누르면 원본을 보여 주고, 손을 떼도 적용하지 않는다', () => {
    vi.useFakeTimers()
    try {
      const h = setup(seedState())
      const btn = screen.getByRole('button', { name: '무늬 3 고르기' })
      fireEvent.pointerDown(btn)
      act(() => vi.advanceTimersByTime(400))
      expect(screen.getByAltText('원본 그림')).toBeInTheDocument()
      fireEvent.pointerUp(btn)
      fireEvent.click(btn)
      expect(h.onApply).not.toHaveBeenCalled()
      expect(screen.queryByAltText('원본 그림')).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('체크로 받을 칸을 고르고, 샘플이면 체크가 없다', () => {
    const s = seedState()
    const h = setup(s)
    fireEvent.click(screen.getByRole('checkbox', { name: '무늬 2 받을 목록에 넣기' }))
    expect(h.onToggleSelect).toHaveBeenCalledWith(s.cells[1].key)
  })

  it.each([
    ['긴 그림', 600, 2400],
    ['납작한 그림', 2000, 600],
  ])('%s: 체크가 그림을 가리지 않는다', (_, width, height) => {
    setup(seedState(), { image: { ...img, width, height } })
    expect(screen.getAllByRole('checkbox')[0].closest('label')).toHaveClass('bottom-0')
  })

  it('샘플 그림에서는 체크와 그 안내가 없다', () => {
    setup(seedState(), { selectable: false })
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.queryByText(/체크하세요/)).not.toBeInTheDocument()
  })

  it('새로 섞기와 돌아가기. 만드는 중이거나 모두 체크했으면 섞지 않는다', () => {
    const h = setup(seedState())
    fireEvent.click(screen.getByRole('button', { name: '새로 섞기' }))
    expect(h.onReshuffle).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: '한 장으로 돌아가기' }))
    expect(h.onClose).toHaveBeenCalled()
  })

  it('만드는 중에는 새로 섞기를 막는다', () => {
    const h = setup(seedState(), { busy: true })
    const btn = screen.getByRole('button', { name: '새로 섞기' })
    expect(btn).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(btn)
    expect(h.onReshuffle).not.toHaveBeenCalled()
  })

  it('방식·개수 바꾸기', () => {
    const h = setup(seedState())
    fireEvent.click(screen.getByRole('radio', { name: '떨림 종류' }))
    expect(h.onMode).toHaveBeenCalledWith('preset')
    fireEvent.click(screen.getByRole('radio', { name: '9칸' }))
    expect(h.onCount).toHaveBeenCalledWith(9)
  })

  it('떨림 종류 비교: 칸 아래 이름, 칸 수 선택 없음, 섞기는 모든 칸의 무늬를 바꾼다', () => {
    const state: VariationState = {
      ...initialVariations,
      open: true,
      mode: 'preset',
      cells: presetCells([{ id: 'm', name: '내 거친 선', createdAt: 1, params: { ...DEFAULT_PARAMS } }], 7),
    }
    const h = setup(state)
    expect(screen.getAllByRole('listitem')).toHaveLength(8)
    expect(screen.getByRole('button', { name: '섬세하게 고르기' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '내 거친 선 고르기' })).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: '칸 수' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '새로 섞기' }))
    expect(h.onNewPattern).toHaveBeenCalled()
  })
})
