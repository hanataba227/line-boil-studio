import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import PreviewPane from '../PreviewPane'
import { DEFAULT_PARAMS } from '../../constants/presets'
import type { ImageFile } from '../../types'

const img: ImageFile = { name: 'a', width: 10, height: 10, dpi: null, dataUrl: 'data:image/png;base64,AA', format: 'PNG' }

describe('PreviewPane', () => {
  it('이미지가 없으면 안내 문구', () => {
    render(<PreviewPane imageFile={null} params={DEFAULT_PARAMS} seed={1} gifResult={null} isProcessing={false} progress={null} />)
    expect(screen.getByText(/이미지를 올리면/)).toBeInTheDocument()
  })

  it('누르고 있는 동안 원본을 보여준다 (C6)', () => {
    render(<PreviewPane imageFile={img} params={DEFAULT_PARAMS} seed={1} gifResult={null} isProcessing={false} progress={null} />)
    const box = screen.getByLabelText('Line Boil 실시간 미리보기').parentElement!
    fireEvent.pointerDown(box)
    expect(screen.getByAltText('원본 비교')).toBeInTheDocument()
    fireEvent.pointerUp(box)
    expect(screen.queryByAltText('원본 비교')).not.toBeInTheDocument()
  })

  it('확대 버튼으로 확대/맞춤 전환, 확대 중에는 누르기 비교 대신 이동 (B4)', () => {
    render(<PreviewPane imageFile={img} params={DEFAULT_PARAMS} seed={1} gifResult={null} isProcessing={false} progress={null} />)
    fireEvent.click(screen.getByText('🔍 확대'))
    expect(screen.getByText('🔍 맞춤')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText(/드래그로 이동/)).toBeInTheDocument()
    const box = screen.getByLabelText('Line Boil 실시간 미리보기').parentElement!
    fireEvent.pointerDown(box)
    expect(screen.queryByAltText('원본 비교')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('🔍 맞춤'))
    expect(screen.getByText('🔍 확대')).toBeInTheDocument()
  })

  it('단일/변형 전환: 변형을 켜면 그리드 자리에 내용을 보여 주고 단일 미리보기는 숨긴다', () => {
    const onToggle = vi.fn()
    const props = { imageFile: img, params: DEFAULT_PARAMS, seed: 1, gifResult: null, isProcessing: false, progress: null }
    const { rerender } = render(<PreviewPane {...props} variations={{ open: false, onToggle, content: <p>GRID</p> }} />)
    expect(screen.getByRole('button', { name: '단일' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText('GRID')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '변형' }))
    expect(onToggle).toHaveBeenCalledWith(true)
    rerender(<PreviewPane {...props} variations={{ open: true, onToggle, content: <p>GRID</p> }} />)
    expect(screen.getByText('GRID')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '변형' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Line Boil 실시간 미리보기').parentElement).toHaveClass('hidden')
  })

  it('재생/일시정지 버튼', () => {
    const onTogglePlay = vi.fn()
    const { rerender } = render(
      <PreviewPane imageFile={img} params={DEFAULT_PARAMS} seed={1} gifResult={null} isProcessing={false} progress={null} playing onTogglePlay={onTogglePlay} />,
    )
    fireEvent.click(screen.getByText('⏸ 일시정지'))
    expect(onTogglePlay).toHaveBeenCalled()
    rerender(
      <PreviewPane imageFile={img} params={DEFAULT_PARAMS} seed={1} gifResult={null} isProcessing={false} progress={null} playing={false} onTogglePlay={onTogglePlay} />,
    )
    expect(screen.getByText('▶ 재생')).toBeInTheDocument()
  })
})
