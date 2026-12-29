import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { act, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ImageFile, ProcessingParams } from '../types'
import type { exportAnimation } from '../engine/encoder'

type ExportOptions = NonNullable<Parameters<typeof exportAnimation>[3]>

// ── 가짜: 미리보기 계산, 파일 읽기, 만들기, 저장 ─────────────────────
vi.mock('../hooks/useLivePreview', () => ({ useLivePreview: () => null }))
vi.mock('../hooks/useVariationFrames', async (orig) => ({
  ...(await orig<typeof import('../hooks/useVariationFrames')>()),
  useVariationFrames: () => ({ frames: {}, rendering: false }),
}))

const saved: string[] = []
vi.mock('../utils/download', () => ({
  saveUrl: (_url: string, name: string) => saved.push(name),
  revokeLater: () => {},
  downloadBlob: (_b: Blob, name: string) => saved.push(name),
}))

const reads = new Map<string, Promise<void>>()
vi.mock('../utils/image-file', async (orig) => {
  const actual = await orig<typeof import('../utils/image-file')>()
  return {
    ...actual,
    fileToImageFile: async (f: File, messages: import('../utils/image-file').ImageFileMessages): Promise<ImageFile> => {
      if (!(f.type in actual.ACCEPTED_TYPES)) throw new Error(messages.unsupported)
      if (f.size > actual.MAX_FILE_SIZE) throw new Error(messages.tooLarge)
      await reads.get(f.name)
      return { name: f.name.replace(/\.\w+$/, ''), width: 800, height: 1000, dpi: null, dataUrl: 'data:x', format: 'PNG' }
    },
  }
})

interface Job {
  image: ImageFile
  params: ProcessingParams
  signal?: AbortSignal
  progress: (p: number) => void
  finish: () => void
  fail: (e: Error) => void
}
const jobs: Job[] = []
/** 만든 파일의 크기를 정해 둘 때 */
const made = { size: 0 }
const run = (image: ImageFile, params: ProcessingParams, opts: ExportOptions) =>
  new Promise<void>((resolve, reject) => {
    jobs.push({ image, params, signal: opts.signal, progress: (p) => opts.onProgress?.(p), finish: resolve, fail: reject })
  })
vi.mock('../engine/encoder', async (orig) => ({
  ...(await orig<typeof import('../engine/encoder')>()),
  exportAnimation: async (image: ImageFile, params: ProcessingParams, seed: number, opts: ExportOptions) => {
    await run(image, params, opts)
    const filename = `${image.name}-${params.outputFormat}-${seed}`
    const blob = new Blob(['x'.repeat(1200)])
    if (made.size) Object.defineProperty(blob, 'size', { value: made.size })
    return { blob, filename, format: params.outputFormat, width: 1, height: 1 }
  },
}))
vi.mock('../engine/batch', async (orig) => ({
  ...(await orig<typeof import('../engine/batch')>()),
  exportVariations: async (image: ImageFile, items: { params: ProcessingParams }[], opts: ExportOptions) => {
    await run(image, items[0].params, opts)
    return { blob: new Blob(['z']), filename: `variations-${items.length}`, done: items.length, failed: 0 }
  },
}))

const { default: App } = await import('../App')
const { SETTINGS_KEY, decodeSettings } = await import('../state/persist')

// ── 도우미 ─────────────────────────────────────────────────────
const settings = () => decodeSettings(localStorage.getItem(SETTINGS_KEY) ?? '')
const png = (name = 'cat.png', type = 'image/png') => new File(['x'], name, { type })
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const gold = () => within(screen.getByRole('group', { name: '받기' })).getAllByRole('button')[0]
const press = (key: string, init: KeyboardEventInit = {}, target: Element | Window = window) =>
  fireEvent.keyDown(target, { key, ...init })
const choose = (file: File) => fireEvent.change(screen.getByLabelText('그림 파일'), { target: { files: [file] } })
const paste = (file: File, target: Element = document.body) => {
  const e = createEvent.paste(target)
  Object.defineProperty(e, 'clipboardData', { value: { items: [{ kind: 'file', type: file.type, getAsFile: () => file }] } })
  fireEvent(target, e)
}
const drop = (file: File, target: Element = document.body) =>
  fireEvent.drop(target, { dataTransfer: { types: ['Files'], files: [file] } })
const openSettings = (tab?: string) => {
  const toggle = screen.getByRole('button', { name: '세부 설정' })
  if (toggle.getAttribute('aria-expanded') !== 'true') fireEvent.click(toggle)
  if (tab) fireEvent.click(screen.getByRole('tab', { name: tab }))
}
async function withImage() {
  render(<App />)
  choose(png())
  await waitFor(() => expect(gold()).toHaveTextContent('GIF 받기'))
}
async function finish(job = jobs[jobs.length - 1]) {
  await act(async () => job.finish())
}

beforeEach(() => {
  localStorage.clear()
  saved.length = 0
  jobs.length = 0
  made.size = 0
  reads.clear()
  URL.createObjectURL = vi.fn(() => 'blob:x')
  URL.revokeObjectURL = vi.fn()
  window.location.hash = ''
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Object.assign(navigator, { canShare: undefined, share: undefined })
})

describe('처음 화면과 샘플', () => {
  it('이름은 Line Boil Studio이고, 건의함과 붓글씨 단어는 없다', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Line Boil Studio$/)
    expect(within(screen.getByRole('banner')).getByRole('link', { name: 'Line Boil Studio' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '건의함' })).not.toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('선이 살아 움직여요')
  })

  it('강하게, 강으로 시작하고, 샘플에는 받기 대신 그림 넣기가 있다', () => {
    render(<App />)
    expect(screen.getByRole('radio', { name: /^강하게/ })).toBeChecked()
    expect(screen.getByRole('radio', { name: '강 (추천)' })).toBeChecked()
    expect(gold()).toHaveTextContent('내 그림 넣기')
    expect(screen.getByRole('status')).toHaveTextContent('그림은 이 브라우저 안에서만 처리해요.')
    expect(screen.queryByRole('button', { name: '형식과 크기' })).not.toBeInTheDocument()
  })

  it('그림 없이 Ctrl+Enter를 누르면 이유를 알려 주고 아무것도 만들지 않는다', () => {
    render(<App />)
    press('Enter', { ctrlKey: true })
    expect(screen.getByRole('alert')).toHaveTextContent('먼저 그림을 넣어 주세요.')
    expect(jobs).toHaveLength(0)
    // 다음 조작을 하면 사라진다
    fireEvent.click(button('샘플 화병'))
    expect(screen.getByRole('alert')).toBeEmptyDOMElement()
  })

  it('샘플은 저장되지 않고, 샘플 비교에는 체크가 없다', () => {
    render(<App />)
    fireEvent.click(button('샘플 화병'))
    expect(localStorage.getItem(SETTINGS_KEY)).not.toMatch(/vase|sample/)
    press('v')
    expect(screen.getAllByRole('button', { name: /^무늬 \d 고르기$/ })).toHaveLength(4)
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('저장된 설정과 링크가 처음 떨림보다 먼저다', () => {
    window.location.hash = '#v=1&f=3&fps=8&st=2&sc=16&bl=0.1&ls=0.6&pad=0&sty=j&lo=0&fmt=GIF&os=1&bg=w&ac=0&seed=2s'
    render(<App />)
    expect(screen.getByText(/예전 방식으로 계산한 설정/)).toBeInTheDocument()
    expect(screen.getByRole('alert')).toBeEmptyDOMElement()
    // 다시 뽑으면 받은 설정이 내 설정이 된다 (자세한 것은 received-link.test.tsx)
    press('r')
    expect(settings()?.params).toMatchObject({ strength: 2, scale: 16, calc: 1 })
  })
})

describe('받기', () => {
  it('한 번 누르면 만들어 바로 저장하고, 다시 받기는 같은 파일을 저장한다', async () => {
    await withImage()
    fireEvent.click(gold())
    act(() => jobs[0].progress(0.42))
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '42')
    expect(gold()).toHaveTextContent('만드는 중 42%')
    fireEvent.click(gold())
    expect(jobs).toHaveLength(1)
    await finish()
    expect(saved).toHaveLength(1)
    expect(gold()).toHaveTextContent('다시 받기')
    expect(screen.getByRole('status')).toHaveTextContent('다 만들었어요 (1KB)')
    fireEvent.click(gold())
    expect(saved).toEqual([saved[0], saved[0]])
    expect(jobs).toHaveLength(1)
  })

  it('설정이나 무늬를 바꾸면 다시 받기가 사라진다', async () => {
    await withImage()
    for (const change of [() => press('r'), () => fireEvent.click(screen.getByRole('radio', { name: '약' }))]) {
      fireEvent.click(gold())
      await finish()
      expect(gold()).toHaveTextContent('다시 받기')
      change()
      expect(gold()).toHaveTextContent('GIF 받기')
    }
  })

  it('취소하면 저장하지 않고 포커스가 금색 버튼으로 간다', async () => {
    await withImage()
    fireEvent.click(gold())
    fireEvent.click(button('취소'))
    expect(jobs[0].signal?.aborted).toBe(true)
    expect(gold()).toHaveFocus()
    await finish()
    expect(saved).toEqual([])
    expect(gold()).toHaveTextContent('GIF 받기')
  })

  it('실패하면 이유를 알리고 다시 시도할 수 있다', async () => {
    await withImage()
    fireEvent.click(gold())
    await act(async () => jobs[0].fail(new Error('boom')))
    expect(screen.getByRole('alert')).toHaveTextContent('만들지 못했어요 (boom)')
    fireEvent.click(gold())
    expect(screen.getByRole('alert')).toBeEmptyDOMElement()
    await finish()
    expect(saved).toHaveLength(1)
  })

  it('만드는 중에 설정을 바꾸면 누른 순간의 설정으로 저장하고, 다시 받기로 남기지 않는다', async () => {
    await withImage()
    fireEvent.click(gold())
    fireEvent.click(screen.getByRole('radio', { name: /^섬세하게/ }))
    await finish()
    expect(saved).toHaveLength(1)
    expect(screen.getByRole('status')).toHaveTextContent('바꾸기 전 설정으로 만든 파일이에요.')
    expect(gold()).toHaveTextContent('GIF 받기')
  })

  it('만드는 중에 새 그림을 넣으면 하던 것을 취소한다', async () => {
    await withImage()
    fireEvent.click(gold())
    paste(png('dog.png'))
    await waitFor(() => expect(jobs[0].signal?.aborted).toBe(true))
    await finish(jobs[0])
    expect(saved).toEqual([])
    fireEvent.click(gold())
    expect(jobs[1].image.name).toBe('dog')
  })

  it('만드는 중에 지원하지 않는 파일을 넣으면 하던 것은 계속한다', async () => {
    await withImage()
    fireEvent.click(gold())
    paste(png('a.gif', 'image/gif'))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('PNG, JPG, WebP'))
    expect(jobs[0].signal?.aborted).toBe(false)
    await finish()
    expect(saved).toHaveLength(1)
    // 앞서 난 오류가 완료 문장을 가리지 않는다
    expect(screen.getByRole('alert')).toBeEmptyDOMElement()
    expect(screen.getByRole('status')).toHaveTextContent('다 만들었어요')
  })

  it('비교에서 체크한 것만 받고, 한 장 화면의 파일과 섞이지 않는다', async () => {
    await withImage()
    press('v')
    const boxes = screen.getAllByRole('checkbox')
    fireEvent.click(boxes[1])
    fireEvent.click(boxes[2])
    expect(gold()).toHaveTextContent('선택한 2개 받기')
    press('Enter', { ctrlKey: true })
    await waitFor(() => expect(jobs).toHaveLength(1))
    await finish()
    expect(saved).toEqual(['variations-2'])
    expect(screen.getByRole('status')).toHaveTextContent('2개를 만들었어요')
    expect(gold()).toHaveTextContent('다시 받기')
    fireEvent.click(boxes[1])
    expect(gold()).toHaveTextContent('선택한 1개 받기')
    fireEvent.click(boxes[2])
    expect(gold()).toHaveTextContent('GIF 받기')
  })

  it('만드는 중에 비교를 닫아도 몇 개를 만들었는지 알려 준다', async () => {
    await withImage()
    press('v')
    const boxes = screen.getAllByRole('checkbox')
    fireEvent.click(boxes[1])
    fireEvent.click(boxes[2])
    fireEvent.click(gold())
    await waitFor(() => expect(jobs).toHaveLength(1))
    press('v')
    await finish()
    expect(saved).toEqual(['variations-2'])
    expect(screen.getByRole('status')).toHaveTextContent('2개를 만들었어요')
    expect(gold()).toHaveTextContent('GIF 받기')
  })

  it('새 그림을 넣으면 이전 그림에서 체크한 칸이 풀린다', async () => {
    await withImage()
    press('v')
    fireEvent.click(screen.getAllByRole('checkbox')[1])
    expect(gold()).toHaveTextContent('선택한 1개 받기')
    paste(png('dog.png'))
    await waitFor(() => expect(gold()).toHaveTextContent('GIF 받기'))
    press('v')
    expect(gold()).toHaveTextContent('GIF 받기')
    for (const b of screen.getAllByRole('checkbox')) expect(b).not.toBeChecked()
  })

  it('비교에서 받기를 취소하면 뒤늦게 저장하지 않는다', async () => {
    await withImage()
    press('v')
    fireEvent.click(screen.getAllByRole('checkbox')[1])
    fireEvent.click(gold())
    await waitFor(() => expect(jobs).toHaveLength(1))
    expect(button('새로 섞기')).toHaveAttribute('aria-disabled', 'true')
    press('Escape')
    await finish()
    expect(saved).toEqual([])
  })

  it('시트가 너무 크면 세부 설정이 닫혀 있어도 이유를 알리고 막는다', async () => {
    localStorage.setItem(SETTINGS_KEY, 'v=1&f=12&fps=8&st=2&sc=16&bl=0.1&fmt=SPRITE&sl=r&os=1&cr=1:1&cs=sns&seed=1')
    render(<App />)
    choose(png())
    await waitFor(() => expect(gold()).toHaveTextContent('스프라이트 시트 받기'))
    expect(gold()).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent('스프라이트 시트가 너무 커요')
    fireEvent.click(gold())
    expect(jobs).toHaveLength(0)
  })

  it('공유는 파일 공유를 지원하는 기기에서 만든 뒤에만 나온다', async () => {
    const share = vi.fn(async () => {})
    Object.assign(navigator, { canShare: () => true, share })
    await withImage()
    expect(screen.queryByRole('button', { name: '공유하기' })).not.toBeInTheDocument()
    fireEvent.click(gold())
    await finish()
    await act(async () => void fireEvent.click(button('공유하기')))
    expect(share).toHaveBeenCalledTimes(1)
  })
})

describe('용도', () => {
  const pick = (name: string) => fireEvent.click(screen.getByRole('radio', { name }))
  const mp4 = () => {
    vi.stubGlobal('VideoEncoder', class {})
    vi.stubGlobal('VideoFrame', class {})
  }

  it('X를 고르면 큰 그림을 줄이고, 새로 열어도 그대로다', async () => {
    localStorage.setItem(SETTINGS_KEY, 'v=1&calc=2&f=3&fps=8&st=5&sc=16&bl=0.1&bg=t&pad=20&os=0.25&seed=1')
    const { unmount } = render(<App />)
    openSettings('파일')
    pick('X')
    expect(settings()?.params).toMatchObject({ outputFormat: 'GIF', outputScale: 'long1080', background: 'transparent', padding: 20 })
    unmount()
    render(<App />)
    openSettings('파일')
    expect(screen.getByRole('radio', { name: 'X' })).toBeChecked()
    expect(screen.getByRole('combobox', { name: '크기' })).toHaveValue('long1080')
    pick('1:1')
    expect(screen.getByRole('radio', { name: 'X' })).not.toBeChecked()
    pick('원본')
    expect(screen.getByRole('radio', { name: 'X' })).toBeChecked()
  })

  it('용도를 차례로 지나가도 투명 배경이 남는다', () => {
    mp4()
    render(<App />)
    openSettings('파일')
    pick('투명')
    for (const name of ['X', '인스타그램 피드', '릴스와 쇼츠', '편집 프로그램']) pick(name)
    expect(settings()?.params).toMatchObject({ outputFormat: 'PNG_SEQ', background: 'transparent', canvasRatio: 'original' })
  })

  it('LINE을 골랐다가 돌아오면 고른 떨림과 배경이 그대로다', () => {
    render(<App />)
    openSettings('파일')
    const before = settings()?.params
    pick('LINE 스티커')
    expect(settings()?.params).toMatchObject({ outputFormat: 'APNG', outputScale: 'line', frameCount: before!.frameCount, background: 'white' })
    expect(screen.getByRole('radio', { name: /^강하게/ })).toBeChecked()
    pick('Discord 스티커')
    pick('기본')
    expect(settings()?.params).toEqual(before)
  })

  it('X용 GIF가 크면 안내가 사라지지 않고 남는다', async () => {
    await withImage()
    openSettings('파일')
    pick('X')
    made.size = 6_000_000
    fireEvent.click(gold())
    await finish()
    expect(screen.getByRole('status')).toHaveTextContent('다 만들었어요 (5.7MB). X 앱에는 올라가지 않을 수 있어요.')
    expect(screen.getByRole('status')).toHaveTextContent('크기를 줄여 보세요.')
    pick('기본')
    fireEvent.click(gold())
    await finish()
    expect(screen.getByRole('status').textContent).toBe('다 만들었어요 (5.7MB)')
  })

  it('인스타그램용 MP4를 만들지 못하면 GIF를 권하지 않는다', async () => {
    mp4()
    await withImage()
    openSettings('파일')
    pick('인스타그램 피드')
    fireEvent.click(gold())
    await act(async () => jobs[0].fail(new Error('MP4_UNSUPPORTED')))
    expect(screen.getByRole('alert')).toHaveTextContent('다른 브라우저에서 열어 주세요.')
    expect(screen.getByRole('alert')).not.toHaveTextContent('GIF')
  })

  it('MP4를 만들 수 없는 브라우저에서 MP4 설정을 열면 GIF로 바뀌었다고 알린다', () => {
    localStorage.setItem(SETTINGS_KEY, 'v=1&calc=2&fmt=MP4&cr=9:16&cs=s&cf=p&seed=2s')
    render(<App />)
    expect(settings()?.params).toMatchObject({ outputFormat: 'GIF', canvasRatio: '9:16' })
    expect(screen.getByRole('status')).toHaveTextContent('이 브라우저에서는 MP4를 만들 수 없어 GIF로 바꿨어요.')
  })

  it('편집 프로그램: 장수와 속도가 다른 칸을 고르면 지금 값 대신 파일 이름을 보라고 한다', async () => {
    await withImage()
    openSettings('파일')
    pick('편집 프로그램')
    press('v')
    fireEvent.click(screen.getAllByRole('checkbox')[1])
    expect(screen.getByText(/그림 3장을 PNG로 받아요/)).toBeInTheDocument()
    pick('떨림 종류')
    fireEvent.click(screen.getAllByRole('checkbox')[1])
    expect(screen.getByText(/파일 이름의 fps 숫자에 맞추고/)).toBeInTheDocument()
  })

  it('꼬리말에서 깃허브, 라이선스, 개인정보 처리방침, 사이트맵으로 간다', () => {
    render(<App />)
    const footer = within(screen.getByRole('navigation', { name: '사이트 정보' }))
    expect(footer.getByRole('link', { name: '깃허브' })).toHaveAttribute('href', expect.stringMatching(/^https:\/\/github\.com\//))
    for (const [name, path] of [['라이선스', 'licenses'], ['개인정보 처리방침', 'privacy'], ['사이트맵', 'sitemap']])
      expect(footer.getByRole('link', { name })).toHaveAttribute('href', `${import.meta.env.BASE_URL}${path}/`)
    expect(footer.getAllByRole('link')).toHaveLength(4)
  })
})

describe('그림 넣기', () => {
  it('떨림을 고른 직후에도 붙여넣을 수 있다', async () => {
    render(<App />)
    const radio = screen.getByRole('radio', { name: /^부드럽게/ })
    fireEvent.click(radio)
    radio.focus()
    paste(png(), radio)
    await waitFor(() => expect(gold()).toHaveTextContent('GIF 받기'))
    expect(screen.getByRole('status')).toHaveTextContent('800 × 1000')
  })

  it('화면 어디에나 끌어다 놓을 수 있다. 글자를 끌면 건드리지 않는다', async () => {
    render(<App />)
    expect(fireEvent.drop(document.body, { dataTransfer: { types: ['text/plain'], files: [] } })).toBe(true)
    expect(drop(png())).toBe(false)
    await waitFor(() => expect(gold()).toHaveTextContent('GIF 받기'))
  })

  it('여는 중에는 받기를 막고, 연달아 넣으면 마지막 그림만 쓴다', async () => {
    let slow = () => {}
    reads.set('slow.png', new Promise((r) => (slow = r)))
    render(<App />)
    paste(png('slow.png'))
    expect(gold()).toHaveTextContent('그림 여는 중')
    expect(gold()).toHaveAttribute('aria-disabled', 'true')
    paste(png('fast.png'))
    await waitFor(() => expect(gold()).toHaveTextContent('GIF 받기'))
    await act(async () => slow())
    fireEvent.click(gold())
    expect(jobs[0].image.name).toBe('fast')
  })

  it('지원하지 않거나 너무 큰 파일은 이유를 알려 준다', async () => {
    render(<App />)
    choose(png('a.gif', 'image/gif'))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('PNG, JPG, WebP 그림만'))
    const big = png('big.png')
    Object.defineProperty(big, 'size', { value: 21 * 1024 * 1024 })
    choose(big)
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('20MB보다 큰'))
    expect(gold()).toHaveTextContent('내 그림 넣기')
  })

  it('일괄 처리 창에 놓은 파일은 본 화면을 바꾸지 않고, 뒤쪽은 inert가 된다', async () => {
    render(<App />)
    openSettings('도구')
    fireEvent.click(button(/^여러 장 한꺼번에/))
    const dialog = await screen.findByRole('dialog', { name: '여러 장 한꺼번에' })
    expect(within(dialog).getByText('지금 설정: 강하게 (세기 강), GIF, 원본 (100%)')).toBeInTheDocument()
    drop(png('in-batch.png'), dialog)
    expect(await within(dialog).findByText('in-batch.png')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: '닫기' }))
    await waitFor(() => expect(dialog).not.toBeInTheDocument())
    expect(gold()).toHaveTextContent('내 그림 넣기')
  })
})

describe('단축키', () => {
  it('R은 무늬만 바꾼다. 고른 라디오나 슬라이더에 포커스가 있어도 된다', () => {
    render(<App />)
    openSettings('떨림')
    for (const el of [document.body, screen.getByRole('radio', { name: /^강하게/ }), screen.getByRole('slider', { name: '속도' })]) {
      const before = settings()
      press('r', {}, el)
      expect(settings()?.seed).not.toBe(before?.seed)
      expect(settings()?.params).toEqual(before?.params)
    }
  })

  it('글자를 입력하는 칸과 select에서는 R과 붙여넣기가 듣지 않는다', async () => {
    await withImage()
    openSettings('파일')
    const before = settings()?.seed
    press('r', {}, screen.getByRole('combobox', { name: '크기' }))
    fireEvent.click(screen.getByRole('tab', { name: '도구' }))
    const name = screen.getByRole('textbox', { name: '프리셋 이름' })
    press('r', {}, name)
    expect(settings()?.seed).toBe(before)
    paste(png('other.png'), name)
    await act(async () => {})
    fireEvent.click(gold())
    expect(jobs[0].image.name).toBe('cat')
  })

  it('Space는 일시정지. 버튼, 고르지 않은 라디오에서는 그 부품의 동작이다', () => {
    render(<App />)
    const playing = () => screen.queryByRole('button', { name: '일시정지' }) !== null
    expect(playing()).toBe(true)
    press(' ')
    expect(playing()).toBe(false)
    press(' ', {}, screen.getByRole('radio', { name: /^강하게/ }))
    expect(playing()).toBe(true)
    for (const el of [
      gold(),
      button('세부 설정'),
      screen.getByRole('radio', { name: /^섬세하게/ }),
    ]) {
      press(' ', {}, el)
      expect(playing()).toBe(true)
    }
  })

  it('비교 화면에서 R은 새로 섞기와 같고, 본 그림의 무늬는 그대로다', async () => {
    await withImage()
    const before = settings()
    press('v')
    const cells = () => screen.getAllByRole('checkbox').map((c) => c.closest('li'))
    const first = cells()
    fireEvent.click(screen.getAllByRole('checkbox')[1])
    press('r')
    const after = cells()
    expect(after.map((li, i) => li === first[i])).toEqual([false, true, false, false])
    // 만드는 중이거나 모두 체크했으면 화면의 버튼처럼 아무 일도 하지 않는다
    fireEvent.click(gold())
    await waitFor(() => expect(jobs).toHaveLength(1))
    press('r')
    expect(cells()).toEqual(after)
    await finish()
    for (const box of screen.getAllByRole('checkbox')) if (!(box as HTMLInputElement).checked) fireEvent.click(box)
    press('r')
    expect(cells()).toEqual(after)
    expect(settings()).toEqual(before)
  })

  it('V로 비교를 열고 숫자로 고른다', () => {
    render(<App />)
    const before = settings()?.seed
    press('3')
    expect(settings()?.seed).toBe(before)
    press('v')
    press('3')
    expect(settings()?.seed).not.toBe(before)
    expect(screen.queryByRole('button', { name: '무늬 1 고르기' })).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('고른 떨림으로 바꿨어요.')
  })
})

describe('포커스', () => {
  it('형식과 크기는 파일 묶음을 펴고 고른 용도로, 직접 고른 설정이면 형식으로 간다', async () => {
    await withImage()
    fireEvent.click(button('형식과 크기'))
    expect(screen.getByRole('tab', { name: '파일' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('radio', { name: '기본' })).toHaveFocus()
    fireEvent.click(screen.getByRole('radio', { name: 'APNG' }))
    fireEvent.click(button('형식과 크기'))
    expect(screen.getByRole('radio', { name: 'APNG' })).toHaveFocus()
  })

  it('비교를 열면 첫 칸, 닫으면 고른 떨림이나 연 자리로 간다', () => {
    render(<App />)
    press('v')
    expect(button('무늬 1 고르기')).toHaveFocus()
    fireEvent.click(button('무늬 2 고르기'))
    expect(document.activeElement).not.toBe(document.body)
  })
})

describe('세부 설정과 도구', () => {
  it('처음 펼치면 떨림 묶음이고 한 번에 하나만 보인다', () => {
    render(<App />)
    expect(screen.queryByRole('tab', { name: '떨림' })).not.toBeInTheDocument()
    openSettings()
    const panel = within(screen.getByRole('region', { name: '세부 설정' }))
    expect(panel.getByRole('tab', { name: '떨림' })).toHaveAttribute('aria-selected', 'true')
    expect(panel.getAllByRole('tab')).toHaveLength(3)
    expect(panel.getAllByRole('tabpanel')).toHaveLength(1)
  })

  it('값을 직접 바꾸면 목록 선택이 풀리고, 처음 설정으로 돌아갈 수 있다', () => {
    render(<App />)
    openSettings('떨림')
    fireEvent.change(screen.getByRole('slider', { name: '움직이는 거리' }), { target: { value: '3.3' } })
    expect(screen.getByText('목록에 없는 떨림이에요.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: '도구' }))
    fireEvent.click(button('처음 설정으로'))
    expect(screen.getByRole('radio', { name: /^강하게/ })).toBeChecked()
  })

  it('같은 떨림을 다시 골라도 고른 세기가 그대로다', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('radio', { name: '약' }))
    fireEvent.click(screen.getByRole('radio', { name: /^강하게/ }))
    expect(screen.getByRole('radio', { name: '약' })).toBeChecked()
  })

  it('내 프리셋: 저장, 쓰기, 이름 바꾸기, 지우기', async () => {
    const user = userEvent.setup()
    render(<App />)
    openSettings('떨림')
    fireEvent.change(screen.getByRole('slider', { name: '움직이는 거리' }), { target: { value: '3.3' } })
    fireEvent.click(screen.getByRole('checkbox', { name: '선만 떨기' }))
    fireEvent.click(screen.getByRole('tab', { name: '도구' }))

    // 빈 이름으로는 저장하지 않는다
    const name = screen.getByRole('textbox', { name: '프리셋 이름' })
    await user.type(name, '   {Enter}')
    expect(screen.queryByRole('button', { name: /쓰기$/ })).not.toBeInTheDocument()
    await user.clear(name)
    await user.type(name, '거친 선{Enter}')
    expect(name).toHaveValue('')
    const stored = JSON.parse(localStorage.getItem('line-boil-studio-custom-presets')!)
    expect(stored[0]).toMatchObject({ name: '거친 선', params: { strength: 3.3, lineOnly: true, calc: 2 } })
    expect(screen.getByText('내 프리셋: 거친 선')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('radio', { name: /^섬세하게/ }))
    fireEvent.click(button('거친 선 쓰기'))
    expect(settings()?.params).toMatchObject({ strength: 3.3, lineOnly: true })
    expect(button('거친 선 쓰기')).toHaveAttribute('aria-pressed', 'true')

    // Esc는 이름만 되돌리고, 한글 조합 중의 Enter는 무시한다
    await user.click(button('거친 선 이름 바꾸기'))
    await user.keyboard('X{Escape}')
    expect(button('거친 선 쓰기')).toBeInTheDocument()
    await user.click(button('거친 선 이름 바꾸기'))
    const edit = screen.getByRole('textbox', { name: '거친 선 이름 바꾸기' })
    fireEvent.change(edit, { target: { value: '새 이름' } })
    fireEvent.keyDown(edit, { key: 'Enter', isComposing: true })
    expect(edit).toBeInTheDocument()
    fireEvent.keyDown(edit, { key: 'Enter' })
    expect(button('새 이름 쓰기')).toBeInTheDocument()

    await user.click(button('새 이름 지우기'))
    expect(screen.queryByRole('button', { name: /쓰기$/ })).not.toBeInTheDocument()
    await waitFor(() => expect(name).toHaveFocus())
  })

  it('프리셋 파일을 가져오고, 읽을 수 없으면 알린다', async () => {
    render(<App />)
    openSettings('도구')
    const pick = (text: string) =>
      fireEvent.change(screen.getByLabelText('프리셋 파일'), { target: { files: [new File([text], 'p.json')] } })
    const params = { frameCount: 4, fps: 10, strength: 2, scale: 16, blurRatio: 0.1 }
    pick(JSON.stringify({ version: 1, presets: [{ id: 'x1', name: '가져온 것', params }] }))
    expect(await screen.findByRole('button', { name: '가져온 것 쓰기' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('프리셋 1개를 가져왔어요.')
    pick('{깨짐')
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('이 파일은 읽을 수 없어요'))
    fireEvent.click(button('파일로 내보내기'))
    expect(saved).toEqual(['line-boil-presets.json'])
  })

  it('설정 링크를 복사한다', async () => {
    const writeText = vi.fn(async (_url: string) => {})
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    render(<App />)
    openSettings('도구')
    await act(async () => void fireEvent.click(button(/^설정 링크 복사/)))
    expect(writeText.mock.calls[0][0]).toContain('#v=1&')
    expect(screen.getByRole('status')).toHaveTextContent('설정 링크를 복사했어요. 그림은 링크에 들어가지 않아요.')
  })

  it('사용법과 자주 묻는 질문 링크, #guide와 #faq 주소는 그 구역으로 옮긴다', async () => {
    const seen: string[] = []
    // jsdom에는 scrollIntoView가 없다
    Element.prototype.scrollIntoView = function (this: Element) {
      seen.push(this.id)
    }
    try {
      window.location.hash = '#/guide'
      render(<App />)
      await waitFor(() => expect(seen).toEqual(['guide']))
      expect(window.location.hash).toBe('')
      fireEvent.click(screen.getByRole('link', { name: '자주 묻는 질문' }))
      expect(seen).toEqual(['guide', 'faq'])
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView
    }
  })

  it('세부 설정은 버튼으로 펼치고, 닫으면 포커스가 버튼으로 돌아온다', () => {
    render(<App />)
    const toggle = button('세부 설정')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('region', { name: '세부 설정' })).not.toBeInTheDocument()
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('region', { name: '세부 설정' })).toHaveAttribute('id', toggle.getAttribute('aria-controls'))
    fireEvent.click(button('세부 설정 닫기'))
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveFocus()
    expect(screen.queryByRole('tab', { name: '떨림' })).not.toBeInTheDocument()
  })
})
