import { describe, it, expect, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'

let previewError: string | null = null
const preview = vi.fn((..._args: unknown[]) => previewError)
vi.mock('../../hooks/useLivePreview', () => ({ useLivePreview: (...a: unknown[]) => preview(...a) }))

const { default: Stage } = await import('../Stage')
import { DEFAULT_PARAMS } from '../../constants/presets'
import { SAMPLES } from '../../samples'
import { HoldMask } from '../../state/hold-mask'

function setup(extra: Partial<Parameters<typeof Stage>[0]> = {}) {
  const h = { onTogglePlay: vi.fn(), onReroll: vi.fn(), onSample: vi.fn(), onError: vi.fn() }
  const props = {
    image: SAMPLES[0].image,
    sample: SAMPLES[0].id,
    params: DEFAULT_PARAMS,
    seed: 1,
    hold: new HoldMask(SAMPLES[0].image),
    playing: true,
    showOriginal: false,
    dragging: false,
    mini: false,
    compare: null,
    ...h,
    ...extra,
  }
  const utils = render(<Stage {...props} />)
  return { ...h, ...utils, props }
}
const own = { sample: null, image: { ...SAMPLES[0].image, name: 'mine' } }
const canvas = () => screen.getByRole('img', { name: '떨리는 그림 미리보기' })

describe('Stage', () => {
  it('샘플 3장을 바꿔 볼 수 있고, 샘플에서는 확대가 없다', () => {
    const h = setup()
    expect(screen.getByRole('button', { name: '샘플 창가' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: '샘플 밤바다' }))
    expect(h.onSample).toHaveBeenCalledWith('sea')
    expect(screen.queryByRole('button', { name: '확대' })).not.toBeInTheDocument()
  })

  it('일시정지, 재생과 다시 제작하기', () => {
    const h = setup()
    fireEvent.click(screen.getByRole('button', { name: '일시정지' }))
    expect(h.onTogglePlay).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '다시 제작하기' }))
    expect(h.onReroll).toHaveBeenCalled()
    h.rerender(<Stage {...h.props} playing={false} />)
    expect(screen.getByRole('button', { name: '재생' })).toBeInTheDocument()
  })

  it('마우스는 누르는 즉시, 손가락은 잠깐 누르고 있어야 원본을 본다', () => {
    vi.useFakeTimers()
    try {
      setup()
      // jsdom의 PointerEvent에는 pointerType이 없어 직접 넣는다
      const press = (type: string) => {
        const e = new Event('pointerdown', { bubbles: true })
        Object.assign(e, { pointerType: type, button: 0, pointerId: 1 })
        act(() => void canvas().dispatchEvent(e))
      }
      press('mouse')
      expect(screen.getByAltText('원본 그림')).toBeInTheDocument()
      fireEvent.pointerUp(canvas())
      expect(screen.queryByAltText('원본 그림')).not.toBeInTheDocument()

      press('touch')
      expect(screen.queryByAltText('원본 그림')).not.toBeInTheDocument()
      act(() => vi.advanceTimersByTime(200))
      expect(screen.getByAltText('원본 그림')).toBeInTheDocument()
      // 화면을 밀기 시작하면 브라우저가 취소를 보낸다
      fireEvent.pointerCancel(canvas())
      expect(screen.queryByAltText('원본 그림')).not.toBeInTheDocument()

      // 두 손가락으로 톡 쳐도 원본이 남지 않는다
      press('touch')
      press('touch')
      fireEvent.pointerUp(canvas())
      act(() => vi.advanceTimersByTime(200))
      expect(screen.queryByAltText('원본 그림')).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('키보드로 원본을 보는 동안 원본이 겹쳐 보인다', () => {
    const h = setup({ showOriginal: true })
    expect(screen.getByAltText('원본 그림')).toBeInTheDocument()
    h.rerender(<Stage {...h.props} showOriginal={false} />)
    expect(screen.queryByAltText('원본 그림')).not.toBeInTheDocument()
  })

  it('그림 아래에는 원본을 보는 버튼이 없고, 그림은 스크롤을 따라오지 않는다', () => {
    setup()
    expect(screen.queryByRole('button', { name: /원본/ })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: '미리보기' }).className).not.toMatch(/sticky|fixed/)
  })

  it('확대는 내 그림에서만. 확대 중에는 눌러도 원본이 나오지 않고, 그림이 바뀌면 풀린다', () => {
    const h = setup(own)
    fireEvent.click(screen.getByRole('button', { name: '확대' }))
    expect(preview.mock.lastCall?.[4]).toMatchObject({ zoomed: true })
    fireEvent.pointerDown(canvas())
    expect(screen.queryByAltText('원본 그림')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '맞추기' })).toBeInTheDocument()
    h.rerender(<Stage {...h.props} image={{ ...own.image, name: 'other' }} />)
    expect(screen.getByRole('button', { name: '확대' })).toBeInTheDocument()
    expect(preview.mock.lastCall?.[4]).toMatchObject({ zoomed: false })
  })

  it('비교 화면이면 그 내용을 보여 주고, 캔버스는 숨긴 채 멈춘다', () => {
    setup({ compare: <p>비교 격자</p> })
    expect(screen.getByText('비교 격자')).toBeInTheDocument()
    expect(document.querySelector('canvas')?.closest('.hidden')).not.toBeNull()
    expect(preview.mock.lastCall?.[4]).toMatchObject({ playing: false })
  })

  it('미리보기를 만들지 못하면 알리고 이전 그림도 치운다', () => {
    previewError = 'boom'
    try {
      const h = setup()
      expect(h.onError).toHaveBeenCalledWith('boom')
      expect(document.querySelector('canvas')).toHaveClass('invisible')
    } finally {
      previewError = null
    }
  })
})
