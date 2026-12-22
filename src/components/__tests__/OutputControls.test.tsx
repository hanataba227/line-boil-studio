import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import OutputControls from '../OutputControls'
import { ProcessingParams, GIFResult, ImageFile } from '../../types'
import { DEFAULT_PARAMS } from '../../constants/presets'

const defaultParams: ProcessingParams = { ...DEFAULT_PARAMS }

const mockImage: ImageFile = {
  name: 'test',
  width: 800,
  height: 600,
  dpi: null,
  dataUrl: 'data:image/png;base64,xxx',
  format: 'PNG',
}

const mockGifResult: GIFResult = {
  blob: new Blob(['gif'], { type: 'image/gif' }),
  objectUrl: 'blob:http://localhost/fake-gif-url',
  filename: 'test-lineboil.gif',
  format: 'GIF',
  width: 800,
  height: 600,
}

function renderOutputControls(
  overrides: {
    params?: ProcessingParams
    imageFile?: ImageFile | null
    gifResult?: GIFResult | null
    isProcessing?: boolean
    progress?: number | null
  } = {},
) {
  const handlers = {
    onGenerate: vi.fn(),
    onCancel: vi.fn(),
    onParamsChange: vi.fn(),
    onDownload: vi.fn(),
  }
  const utils = render(
    <OutputControls
      params={overrides.params ?? defaultParams}
      imageFile={overrides.imageFile === undefined ? mockImage : overrides.imageFile}
      gifResult={overrides.gifResult ?? null}
      isProcessing={overrides.isProcessing ?? false}
      progress={overrides.progress ?? null}
      {...handlers}
    />,
  )
  return { ...utils, ...handlers }
}

describe('OutputControls', () => {
  it('프레임 묶음에 PNG 프레임·스프라이트 시트가 있고 고르면 형식이 바뀐다', () => {
    const { onParamsChange } = renderOutputControls()
    fireEvent.click(screen.getByLabelText('PNG 프레임'))
    expect(onParamsChange).toHaveBeenCalledWith({ outputFormat: 'PNG_SEQ' })
    fireEvent.click(screen.getByLabelText('스프라이트 시트'))
    expect(onParamsChange).toHaveBeenCalledWith({ outputFormat: 'SPRITE' })
  })

  it('PNG 프레임: 안내 문구와 생성 버튼 이름, 256색 옵션 없음', () => {
    renderOutputControls({ params: { ...defaultParams, outputFormat: 'PNG_SEQ' } })
    expect(screen.getByText(/ZIP으로 받아요/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'PNG 프레임 생성하기' })).toBeEnabled()
    expect(screen.queryByText('용량 줄이기 (256색)')).not.toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: '스프라이트 시트 배치 선택' })).not.toBeInTheDocument()
  })

  it('스프라이트: 배치를 고를 수 있고 시트 크기를 보여 준다', () => {
    // 800×600, 3프레임, 격자 → 2열 × 2행
    const { onParamsChange } = renderOutputControls({ params: { ...defaultParams, outputFormat: 'SPRITE', frameCount: 3 } })
    expect(screen.getByTestId('sheet-size')).toHaveTextContent('시트 2열 × 2행 · 1600 × 1200 px')
    fireEvent.click(screen.getByLabelText('가로 한 줄'))
    expect(onParamsChange).toHaveBeenCalledWith({ spriteLayout: 'row' })
  })

  it('스프라이트 시트가 한계를 넘으면 생성 버튼을 막고 안내한다', () => {
    // 800×600 × 12프레임 한 줄 → 9600×600 (긴 변 8192 초과)
    renderOutputControls({ params: { ...defaultParams, outputFormat: 'SPRITE', frameCount: 12, spriteLayout: 'row' } })
    expect(screen.getByRole('alert')).toHaveTextContent('스프라이트 시트가 너무 커요 (9600×600)')
    expect(screen.getByRole('button', { name: '스프라이트 시트 생성하기' })).toBeDisabled()
    expect(screen.queryByTestId('sheet-size')).not.toBeInTheDocument()
  })

  it('"여러 장 한꺼번에"는 파일을 바로 고르지 않고 패널을 연다, 생성 중에는 숨긴다', () => {
    const onOpenBatch = vi.fn()
    const { rerender } = render(
      <OutputControls params={defaultParams} imageFile={null} gifResult={null} isProcessing={false} progress={null}
        onGenerate={vi.fn()} onCancel={vi.fn()} onParamsChange={vi.fn()} onDownload={vi.fn()} onOpenBatch={onOpenBatch} />,
    )
    expect(document.querySelector('input[type=file]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '여러 장 한꺼번에' }))
    expect(onOpenBatch).toHaveBeenCalled()
    rerender(
      <OutputControls params={defaultParams} imageFile={null} gifResult={null} isProcessing progress={0.3}
        onGenerate={vi.fn()} onCancel={vi.fn()} onParamsChange={vi.fn()} onDownload={vi.fn()} onOpenBatch={onOpenBatch} />,
    )
    expect(screen.queryByRole('button', { name: '여러 장 한꺼번에' })).not.toBeInTheDocument()
  })

  it('section에 "출력 설정" aria-label이 있다', () => {
    renderOutputControls()
    expect(screen.getByRole('region', { name: '출력 설정' })).toBeInTheDocument()
  })

  it('실제로 지원하는 GIF, APNG 포맷만 표시한다', () => {
    renderOutputControls()
    const group = screen.getByRole('radiogroup', { name: '출력 포맷 선택' })
    const values = Array.from(group.querySelectorAll('input')).map((i) => i.value)
    expect(values).toEqual(['GIF', 'APNG', 'PNG_SEQ', 'SPRITE'])
  })

  it('WebCodecs를 지원하면 MP4도 표시하고, 투명 배경이면 흰 배경 안내 (C7)', () => {
    vi.stubGlobal('VideoEncoder', class {})
    vi.stubGlobal('VideoFrame', class {})
    try {
      renderOutputControls({ params: { ...defaultParams, outputFormat: 'MP4', background: 'transparent' } })
      const group = screen.getByRole('radiogroup', { name: '출력 포맷 선택' })
      expect(Array.from(group.querySelectorAll('input')).map((i) => i.value)).toEqual(['GIF', 'APNG', 'MP4', 'PNG_SEQ', 'SPRITE'])
      expect(screen.getByText(/MP4는 투명을 지원하지 않아/)).toBeInTheDocument()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('포맷 변경 시 onParamsChange가 호출된다', () => {
    const { onParamsChange } = renderOutputControls()
    fireEvent.click(screen.getByDisplayValue('APNG'))
    expect(onParamsChange).toHaveBeenCalledWith({ outputFormat: 'APNG' })
  })

  it('배경 변경 시 onParamsChange가 호출된다', () => {
    const { onParamsChange } = renderOutputControls()
    fireEvent.click(screen.getByDisplayValue('transparent'))
    expect(onParamsChange).toHaveBeenCalledWith({ background: 'transparent' })
  })

  it('GIF + 투명 조합이면 APNG 추천 안내를 보여준다', () => {
    renderOutputControls({ params: { ...defaultParams, background: 'transparent' } })
    expect(screen.getByText(/APNG를 추천/)).toBeInTheDocument()
  })

  it('출력 크기 변경 시 배율과 예상 픽셀이 반영된다', () => {
    const { onParamsChange } = renderOutputControls({
      params: { ...defaultParams, outputScale: 0.5 },
    })
    expect(screen.getByTestId('output-size')).toHaveTextContent('400 × 300 px')
    expect(screen.getByTestId('output-size')).toHaveTextContent('메모리 약 3MB')
    fireEvent.change(screen.getByLabelText('출력 크기'), { target: { value: '0.25' } })
    expect(onParamsChange).toHaveBeenCalledWith({ outputScale: 0.25 })
  })

  it('큰 출력이면 메모리 경고를 보여준다', () => {
    renderOutputControls({ imageFile: { ...mockImage, width: 4000, height: 4000 } })
    expect(screen.getByText(/50% 이하를 권장/)).toBeInTheDocument()
  })

  it('작은 출력이면 메모리 경고가 없다', () => {
    renderOutputControls()
    expect(screen.queryByText(/50% 이하를 권장/)).not.toBeInTheDocument()
  })

  it('APNG일 때만 용량 줄이기 옵션을 보여준다', () => {
    const { onParamsChange, rerender } = renderOutputControls()
    expect(screen.queryByLabelText('용량 줄이기 (256색)')).not.toBeInTheDocument()
    rerender(
      <OutputControls
        params={{ ...defaultParams, outputFormat: 'APNG' }}
        imageFile={mockImage}
        gifResult={null}
        isProcessing={false}
        progress={null}
        onGenerate={vi.fn()}
        onCancel={vi.fn()}
        onParamsChange={onParamsChange}
        onDownload={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByLabelText('용량 줄이기 (256색)'))
    expect(onParamsChange).toHaveBeenCalledWith({ apngCompact: true })
  })

  it('여백을 주면 출력 크기에 사방 여백이 더해진다', () => {
    const { onParamsChange } = renderOutputControls({ params: { ...defaultParams, padding: 20 } })
    expect(screen.getByTestId('output-size')).toHaveTextContent('840 × 640 px')
    fireEvent.change(screen.getByLabelText(/가장자리 여백/), { target: { value: '32' } })
    expect(onParamsChange).toHaveBeenCalledWith({ padding: 32 })
  })

  it('DPI 정보가 없으면 300 DPI 환산 옵션이 비활성화된다', () => {
    renderOutputControls()
    const opt = screen.getByRole('option', { name: /300 DPI 환산/ }) as HTMLOptionElement
    expect(opt.disabled).toBe(true)
  })

  it('DPI 정보가 있으면 300 DPI 환산 옵션을 선택할 수 있다', () => {
    renderOutputControls({ imageFile: { ...mockImage, dpi: 150 } })
    const opt = screen.getByRole('option', { name: /300 DPI 환산/ }) as HTMLOptionElement
    expect(opt.disabled).toBe(false)
  })

  it('이미지가 없으면 생성 버튼이 비활성화된다', () => {
    renderOutputControls({ imageFile: null })
    expect(screen.getByRole('button', { name: 'GIF 생성하기' })).toBeDisabled()
  })

  it('생성 버튼 클릭 시 onGenerate가 호출된다', () => {
    const { onGenerate } = renderOutputControls()
    fireEvent.click(screen.getByRole('button', { name: 'GIF 생성하기' }))
    expect(onGenerate).toHaveBeenCalledTimes(1)
  })

  it('생성 중에는 진행률과 취소 버튼을 보여준다', () => {
    const { onCancel } = renderOutputControls({ isProcessing: true, progress: 0.42 })
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '42')
    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('결과가 있으면 파일 크기와 함께 다운로드 버튼을 보여준다', () => {
    const { onDownload } = renderOutputControls({ gifResult: mockGifResult })
    const btn = screen.getByRole('button', { name: /다운로드/ })
    expect(btn).toHaveTextContent('3 B')
    fireEvent.click(btn)
    expect(onDownload).toHaveBeenCalledTimes(1)
  })

  it('공유를 지원하면 공유하기 버튼이 나온다 (C3)', () => {
    const onShare = vi.fn()
    render(
      <OutputControls
        params={defaultParams}
        imageFile={mockImage}
        gifResult={mockGifResult}
        isProcessing={false}
        progress={null}
        onGenerate={vi.fn()}
        onCancel={vi.fn()}
        onParamsChange={vi.fn()}
        onDownload={vi.fn()}
        onShare={onShare}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: '공유하기' }))
    expect(onShare).toHaveBeenCalled()
  })

  it('공유 미지원이면 공유하기 버튼이 없다', () => {
    renderOutputControls({ gifResult: mockGifResult })
    expect(screen.queryByRole('button', { name: '공유하기' })).not.toBeInTheDocument()
  })

  it('결과가 없으면 다운로드 버튼이 없다', () => {
    renderOutputControls()
    expect(screen.queryByRole('button', { name: /다운로드/ })).not.toBeInTheDocument()
  })
})

describe('OutputControls: 캔버스 비율', () => {
  const framed: ProcessingParams = { ...DEFAULT_PARAMS, canvasRatio: '9:16' }

  it('원본 비율이면 맞춤·크기 선택이 없고, 비율을 고르면 알린다', () => {
    const { onParamsChange } = renderOutputControls()
    expect(screen.queryByLabelText('꽉 채워 자르기')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('SNS 권장 크기')).not.toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('4:5'))
    expect(onParamsChange).toHaveBeenCalledWith({ canvasRatio: '4:5' })
  })

  it('SNS 크기: 권장 크기를 보여 주고 배율 선택을 숨기며, 확대되면 알린다', () => {
    const { onParamsChange } = renderOutputControls({ params: framed })
    expect(screen.getByTestId('output-size')).toHaveTextContent('1080 × 1920')
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.getByText(/1\.4배로 키워서/)).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('그림 해상도 유지'))
    expect(onParamsChange).toHaveBeenCalledWith({ canvasSize: 'image' })
  })

  it('그림 해상도 유지: 배율 선택이 보이고 확대 안내가 없다', () => {
    renderOutputControls({ params: { ...framed, canvasSize: 'image' } })
    expect(screen.getByRole('combobox')).toBeInTheDocument()
    expect(screen.getByTestId('output-size')).toHaveTextContent('800 × 1422')
    expect(screen.queryByText(/배로 키워서/)).not.toBeInTheDocument()
  })

  it('자르기에서는 여백 슬라이더를 쓸 수 없다', () => {
    renderOutputControls({ params: { ...framed, canvasFit: 'crop' } })
    expect(screen.getByRole('slider')).toBeDisabled()
  })

  it('배경을 직접 고르면 색 선택이 나온다', () => {
    const { onParamsChange } = renderOutputControls({ params: { ...DEFAULT_PARAMS, background: 'color' } })
    fireEvent.change(screen.getByLabelText('배경색 고르기'), { target: { value: '#ff0000' } })
    expect(onParamsChange).toHaveBeenCalledWith({ backgroundColor: '#ff0000' })
  })
})
