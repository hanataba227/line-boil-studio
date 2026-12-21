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
