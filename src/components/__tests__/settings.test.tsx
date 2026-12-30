import { afterEach, describe, it, expect, vi } from 'vitest'
import { ko } from '../../i18n/ko'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import FileTab from '../settings/FileTab'
import WobbleTab from '../settings/WobbleTab'
import { DEFAULT_PARAMS } from '../../constants/presets'
import type { LineMap } from '../../engine/linemap'
import type { ImageFile, ProcessingParams } from '../../types'

const lineMap = { empty: false }
vi.mock('../../engine/lines', () => ({
  lineMapFor: async (): Promise<LineMap> => ({ data: new Uint8Array(1), w: 1, h: 1, empty: lineMap.empty }),
}))

const solid = { value: false }
vi.mock('../../engine/image', () => ({
  loadImage: async () => ({}),
  rasterize: () => ({}),
  isSolid: () => solid.value,
}))

const img: ImageFile = { name: 'cat', width: 800, height: 600, dpi: null, dataUrl: 'data:x', format: 'PNG' }

function file(params: Partial<ProcessingParams> = {}, image: ImageFile | null = img) {
  const onChange = vi.fn()
  render(<FileTab params={{ ...DEFAULT_PARAMS, ...params }} image={image} onChange={onChange} />)
  return onChange
}
function wobble(params: Partial<ProcessingParams> = {}) {
  const onChange = vi.fn()
  render(<WobbleTab params={{ ...DEFAULT_PARAMS, ...params }} image={img} onChange={onChange} />)
  return onChange
}

afterEach(() => vi.unstubAllGlobals())

describe('파일 묶음: 용도', () => {
  const mp4 = () => {
    vi.stubGlobal('VideoEncoder', class {})
    vi.stubGlobal('VideoFrame', class {})
  }
  const purposes = () => within(screen.getByRole('radiogroup', { name: '용도' }))

  it('고르면 형식·비율·맞춤·크기를 한 번에 알리고, 배경과 여백은 건드리지 않는다', () => {
    mp4()
    const onChange = file({ background: 'transparent', padding: 20 })
    expect(purposes().getByRole('radio', { name: '기본' })).toBeChecked()
    expect(purposes().getAllByRole('radio')).toHaveLength(8)
    fireEvent.click(purposes().getByRole('radio', { name: '릴스와 쇼츠' }))
    expect(onChange).toHaveBeenCalledWith({
      outputFormat: 'MP4',
      canvasRatio: '9:16',
      canvasFit: 'pad',
      canvasSize: 'sns',
      outputScale: 1,
    })
  })

  it('직접 바꾼 설정이면 아무것도 골라져 있지 않다', () => {
    file({ outputScale: 0.5 })
    for (const r of purposes().getAllByRole('radio')) expect(r).not.toBeChecked()
    expect(screen.getByText('직접 고른 설정이에요.')).toBeInTheDocument()
  })

  it('MP4를 만들 수 없으면 두 용도 대신 이유가 나온다', () => {
    file()
    expect(purposes().getAllByRole('radio')).toHaveLength(6)
    // 묶음의 설명으로 이어져 있어 화면 낭독에서도 들린다
    expect(screen.getByRole('radiogroup', { name: '용도' })).toHaveAccessibleDescription(
      /^원본 크기로 받아요\. .*인스타그램용은 고를 수 없어요/,
    )
  })

  it('편집 프로그램은 실제 장수와 속도를 알려 준다', () => {
    file({ outputFormat: 'PNG_SEQ', frameCount: 8, fps: 12 })
    expect(screen.getByText(/그림 8장을 PNG로 받아요.*1초에 12장으로/)).toBeInTheDocument()
  })

  it('원본이 너무 커서 줄어들면 함께 알린다', () => {
    file({}, { ...img, width: 6000, height: 3000 })
    expect(screen.getByText('원본 크기로 받아요. 긴 변 4096px까지 줄여요.')).toBeInTheDocument()
  })

  it('X: 투명하면 배경색을 권하고, APNG를 권하지 않는다', () => {
    file({ outputScale: 'long1080', background: 'transparent' }, { ...img, width: 1600, height: 2000 })
    expect(purposes().getByRole('radio', { name: 'X' })).toBeChecked()
    expect(screen.getByText('받는 크기 864 × 1080')).toBeInTheDocument()
    expect(screen.getByText(/X에서는 투명한 곳이/)).toBeInTheDocument()
    expect(screen.queryByText(/APNG가 더 깔끔해요/)).not.toBeInTheDocument()
  })

  it('스티커는 고를 것이 없는 묶음을 감추고, 어떻게 만드는지 알린다', () => {
    file({ outputFormat: 'APNG', outputScale: 'line' }, { ...img, width: 200, height: 100 })
    expect(purposes().getByRole('radio', { name: 'LINE 스티커' })).toBeChecked()
    expect(screen.getByText(/그림 8장을 4번 반복해 4초 동안 움직여요/)).toBeInTheDocument()
    expect(screen.getByText('받는 크기 320 × 160')).toBeInTheDocument()
    expect(screen.getByText(/1\.6배로 키워요/)).toBeInTheDocument()
    for (const name of ['형식', '비율', '크기 기준', '배경']) expect(screen.queryByRole('radiogroup', { name })).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.getByRole('slider', { name: '가장자리 여백' })).toBeEnabled()
    cleanup()
    file({ outputFormat: 'APNG', canvasRatio: '1:1', canvasSize: 'image', outputScale: 'discord' })
    expect(purposes().getByRole('radio', { name: 'Discord 스티커' })).toBeChecked()
    expect(screen.getByText('받는 크기 320 × 320')).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: '크기 기준' })).not.toBeInTheDocument()
  })

  it('카카오는 몇 장을 받는지, 어디에 넣고 몇 초로 맞추는지 알리고 도구를 새 창으로 연다', () => {
    file({ outputFormat: 'PNG_SEQ', canvasRatio: '1:1', canvasSize: 'image', outputScale: 'kakao', fps: 8, frameCount: 3 })
    expect(purposes().getByRole('radio', { name: '카카오 이모티콘' })).toBeChecked()
    expect(screen.getByText(/PNG 8장을 ZIP으로 받아요\. .*재생 시간을 0\.13초로 맞추세요\./)).toBeInTheDocument()
    expect(screen.getByText('받는 크기 360 × 360')).toBeInTheDocument()
    expect(ko.purpose.kakaoHint()).toContain('PNG를 ZIP으로')
    const link = screen.getByRole('link', { name: /카카오 WebP Animator 열기/ })
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.queryByRole('radiogroup', { name: '형식' })).not.toBeInTheDocument()
  })

  it('배경이 투명해야 하는 용도인데 그림에 배경이 있으면 만들기 전에 알린다', async () => {
    solid.value = true
    file({ outputFormat: 'APNG', outputScale: 'line' })
    expect(await screen.findByText(/그림에 배경이 있어요/)).toBeInTheDocument()
    cleanup()
    file({ outputFormat: 'PNG_SEQ', canvasRatio: '1:1', canvasSize: 'image', outputScale: 'kakao' })
    expect(await screen.findByText(/그림에 배경이 있어요/)).toBeInTheDocument()
    cleanup()
    solid.value = false
    file({ outputFormat: 'APNG', outputScale: 'line' })
    await new Promise((r) => setTimeout(r, 30))
    expect(screen.queryByText(/그림에 배경이 있어요/)).not.toBeInTheDocument()
  })

  it('작은 그림을 키울 때 용도를 깨는 방법을 권하지 않는다', () => {
    mp4()
    file({ outputFormat: 'MP4', canvasRatio: '4:5' }, { ...img, width: 400, height: 500 })
    expect(screen.getByText(/2\.7배로 키워요/)).toBeInTheDocument()
    expect(screen.queryByText(/"그림 해상도"를 고르세요/)).not.toBeInTheDocument()
  })
})

describe('파일 묶음: 형식', () => {
  it('MP4를 지원하지 않으면 보여 주지 않고, 고르면 알린다', () => {
    const onChange = file()
    expect(screen.queryByRole('radio', { name: 'MP4' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'PNG 프레임' }))
    expect(onChange).toHaveBeenCalledWith({ outputFormat: 'PNG_SEQ' })
  })

  it('WebCodecs가 있으면 MP4도 나오고, 투명 배경이면 흰 배경이 된다고 알린다', () => {
    vi.stubGlobal('VideoEncoder', class {})
    vi.stubGlobal('VideoFrame', class {})
    file({ outputFormat: 'MP4', background: 'transparent' })
    expect(screen.getByRole('radio', { name: 'MP4' })).toBeChecked()
    expect(screen.getByText(/흰 배경으로 저장돼요/)).toBeInTheDocument()
  })

  it('용량 줄이기는 APNG에서만', () => {
    const onChange = file({ outputFormat: 'APNG', apngCompact: false })
    fireEvent.click(screen.getByRole('checkbox', { name: '용량 줄이기 (256색)' }))
    expect(onChange).toHaveBeenCalledWith({ apngCompact: true })
  })

  it('PNG 프레임에는 용량 줄이기와 시트 배치가 없다', () => {
    file({ outputFormat: 'PNG_SEQ' })
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: '시트 배치' })).not.toBeInTheDocument()
  })

  it('스프라이트: 배치를 고르고 시트 크기를 본다', () => {
    const onChange = file({ outputFormat: 'SPRITE', frameCount: 4, spriteLayout: 'grid' })
    expect(screen.getByText('시트 2열 × 2행, 1600 × 1200')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: '가로 한 줄' }))
    expect(onChange).toHaveBeenCalledWith({ spriteLayout: 'row' })
  })

  it('시트가 너무 크면 그 자리에서 알린다', () => {
    file({ outputFormat: 'SPRITE', frameCount: 12, spriteLayout: 'row' }, { ...img, width: 4000, height: 4000 })
    expect(screen.getByText(/스프라이트 시트가 너무 커요/)).toBeInTheDocument()
  })
})

describe('파일 묶음: 비율과 크기', () => {
  it('원본 비율이면 맞추는 방법과 크기 기준이 없고, 비율을 고르면 알린다', () => {
    const onChange = file()
    expect(screen.queryByRole('radiogroup', { name: '맞추는 방법' })).not.toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: '크기 기준' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: '4:5' }))
    expect(onChange).toHaveBeenCalledWith({ canvasRatio: '4:5' })
  })

  it('이름, 원본 크기, DPI와 결과 크기를 보여 준다', () => {
    file({ outputScale: 0.5 }, { ...img, dpi: 144 })
    expect(screen.getByText('cat, 800 × 600, 144 DPI')).toBeInTheDocument()
    expect(screen.getByText('받는 크기 400 × 300')).toBeInTheDocument()
  })

  it('배율을 바꾸면 숫자로 알린다', () => {
    const onChange = file()
    fireEvent.change(screen.getByRole('combobox', { name: '크기' }), { target: { value: '0.5' } })
    expect(onChange).toHaveBeenCalledWith({ outputScale: 0.5 })
    fireEvent.change(screen.getByRole('combobox', { name: '크기' }), { target: { value: 'long1080' } })
    expect(onChange).toHaveBeenLastCalledWith({ outputScale: 'long1080' })
  })

  it('300 DPI 환산은 DPI 정보가 있을 때만 고를 수 있다', () => {
    file()
    expect(screen.getByRole('option', { name: '300 DPI 환산 (DPI 정보 없음)' })).toBeDisabled()
  })

  it('DPI 정보가 있으면 300 DPI 환산을 고를 수 있다', () => {
    const onChange = file({}, { ...img, dpi: 72 })
    fireEvent.change(screen.getByRole('combobox', { name: '크기' }), { target: { value: 'print300' } })
    expect(onChange).toHaveBeenCalledWith({ outputScale: 'print300' })
  })

  it('SNS 크기: 배율 선택을 숨기고, 작은 그림을 키우면 알린다', () => {
    file({ canvasRatio: '1:1', canvasSize: 'sns' }, { ...img, width: 300, height: 300 })
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.getByText('받는 크기 1080 × 1080')).toBeInTheDocument()
    expect(screen.getByText(/3\.6배로 키워서/)).toBeInTheDocument()
  })

  it('그림 해상도 기준이면 배율 선택이 있고 확대 안내가 없다', () => {
    file({ canvasRatio: '1:1', canvasSize: 'image' }, { ...img, width: 300, height: 300 })
    expect(screen.getByRole('combobox', { name: '크기' })).toBeInTheDocument()
    expect(screen.queryByText(/배로 키워서/)).not.toBeInTheDocument()
  })

  it('메모리 안내는 큰 그림에서만', () => {
    file({ frameCount: 12 }, { ...img, width: 6000, height: 6000 })
    expect(screen.getByText(/메모리를 약 \d+MB/)).toBeInTheDocument()
  })

  it('작은 그림이거나 샘플을 보는 중이면 메모리 안내가 없다', () => {
    file({}, null)
    expect(screen.queryByText(/메모리를 약/)).not.toBeInTheDocument()
    expect(screen.queryByText(/^받는 크기/)).not.toBeInTheDocument()
  })
})

describe('파일 묶음: 배경과 여백', () => {
  it('배경을 고르고, GIF에 투명이면 APNG를 권한다', () => {
    const onChange = file({ background: 'transparent' })
    expect(screen.getByText(/APNG가 더 깔끔해요/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: '흰색' }))
    expect(onChange).toHaveBeenCalledWith({ background: 'white' })
  })

  it('직접 고르기면 색 선택이 나온다', () => {
    const onChange = file({ background: 'color', backgroundColor: '#112233' })
    fireEvent.change(screen.getByLabelText('배경색'), { target: { value: '#445566' } })
    expect(onChange).toHaveBeenCalledWith({ backgroundColor: '#445566' })
  })

  it('여백을 주면 결과 크기가 커진다', () => {
    file({ padding: 20 })
    expect(screen.getByText('받는 크기 840 × 640')).toBeInTheDocument()
  })

  it('꽉 채워 자르기에서는 여백을 쓸 수 없다', () => {
    file({ canvasRatio: '1:1', canvasFit: 'crop' })
    expect(screen.getByRole('slider', { name: '가장자리 여백' })).toBeDisabled()
  })
})

describe('떨림 묶음', () => {
  it('값을 쉬운 말로 읽어 주고 바꾸면 알린다', () => {
    const onChange = wobble({ fps: 8 })
    const speed = screen.getByRole('slider', { name: '속도' })
    expect(speed).toHaveAttribute('aria-valuetext', '1초에 8장')
    fireEvent.change(speed, { target: { value: '10' } })
    expect(onChange).toHaveBeenCalledWith({ fps: 10 })
    expect(screen.getAllByRole('slider')).toHaveLength(5)
  })

  it('LINE이면 규격에 맞춘 장수를 알린다. 이미 맞으면 알리지 않는다', () => {
    const line = { outputFormat: 'APNG', outputScale: 'line' } as const
    wobble({ ...line, fps: 8, frameCount: 3 })
    expect(screen.getByText('LINE에 맞게 그림 8장으로 만들어요.')).toBeInTheDocument()
    cleanup()
    wobble({ ...line, fps: 8, frameCount: 8 })
    expect(screen.queryByText(/LINE에 맞게/)).not.toBeInTheDocument()
    cleanup()
    wobble({ ...line, fps: 24, frameCount: 8 })
    expect(screen.getByText('LINE에 맞게 1초에 20장씩, 모두 20장으로 만들어요.')).toBeInTheDocument()
  })

  it('스티커에서 약한 떨림을 키우면 알린다', () => {
    wobble({ outputFormat: 'APNG', outputScale: 'line', strength: 1 })
    expect(screen.getByText(/작은 스티커에서도 보이게/)).toBeInTheDocument()
    expect(screen.getByRole('slider', { name: '움직이는 거리' })).toHaveAttribute('aria-valuetext', '1.0')
    cleanup()
    wobble({ outputFormat: 'APNG', outputScale: 'line', strength: 5 })
    expect(screen.queryByText(/작은 스티커에서도/)).not.toBeInTheDocument()
    cleanup()
    wobble({ strength: 1 })
    expect(screen.queryByText(/작은 스티커에서도/)).not.toBeInTheDocument()
  })

  it('움직이는 방식을 바꾸고, 부드럽게인데 장수가 적으면 안내한다', () => {
    const onChange = wobble({ style: 'smooth', frameCount: 3 })
    expect(screen.getByText(/6장 이상일 때/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: '끊어지게' }))
    expect(onChange).toHaveBeenCalledWith({ style: 'jitter' })
  })

  it('선만 떨기를 켰을 때만 민감도가 나온다', () => {
    const onChange = wobble({ lineOnly: true, lineSensitivity: 0.6 })
    const s = screen.getByRole('slider', { name: '연한 선까지' })
    expect(s).toHaveAttribute('aria-valuetext', '60%')
    fireEvent.change(s, { target: { value: '0.8' } })
    expect(onChange).toHaveBeenCalledWith({ lineSensitivity: 0.8 })
    fireEvent.click(screen.getByRole('checkbox', { name: '선만 떨기' }))
    expect(onChange).toHaveBeenCalledWith({ lineOnly: false })
  })

  it('선만 떨기를 켜면 예전 방식과 새 방식을 오갈 수 있다', () => {
    wobble()
    expect(screen.queryByRole('button', { name: /방식으로$/ })).not.toBeInTheDocument()
    const toOld = wobble({ lineOnly: true })
    fireEvent.click(screen.getByRole('button', { name: '예전 방식으로' }))
    expect(toOld).toHaveBeenCalledWith({ lineVer: 1 })
    const toNew = wobble({ lineOnly: true, lineVer: 1 })
    expect(screen.getByText(/어두운 곳을 모두 움직여요/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '새 방식으로' }))
    expect(toNew).toHaveBeenCalledWith({ lineVer: 2 })
  })

  it('움직일 선이 없으면 알려 준다. 예전 방식에서는 알리지 않는다', async () => {
    lineMap.empty = true
    wobble({ lineOnly: true })
    expect(await screen.findByText('움직일 선이 없어요. 연한 선까지 올려 보세요.')).toBeInTheDocument()
    cleanup()
    wobble({ lineOnly: true, lineVer: 1 })
    await new Promise((r) => setTimeout(r, 60))
    expect(screen.queryByText(/움직일 선이 없어요/)).not.toBeInTheDocument()
    lineMap.empty = false
  })
})
