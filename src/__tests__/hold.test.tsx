/** 떨지 않을 곳: 세부 설정의 줄, 창과 뒤로 가기, 받기·링크·비교와의 관계 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ImageFile } from '../types'
import type { ExportOptions } from '../engine/encoder'

vi.mock('../hooks/useLivePreview', () => ({ useLivePreview: () => null }))
vi.mock('../utils/download', () => ({ saveUrl: () => {}, revokeLater: () => {}, downloadBlob: () => {} }))
vi.mock('../utils/image-file', async (orig) => ({
  ...(await orig<typeof import('../utils/image-file')>()),
  fileToImageFile: async (f: File): Promise<ImageFile> => {
    await opening
    return { name: f.name, width: 800, height: 1000, dpi: null, dataUrl: 'data:x', format: 'PNG' }
  },
}))
let opening: Promise<void> | null = null
const made: ExportOptions[] = []
let gate: Promise<void> | null = null
vi.mock('../engine/encoder', async (orig) => ({
  ...(await orig<typeof import('../engine/encoder')>()),
  exportAnimation: async (_i: unknown, _p: unknown, _s: unknown, opts: ExportOptions) => {
    made.push(opts)
    await gate
    return { blob: new Blob(['x'.repeat(1200)]), filename: 'a.gif', format: 'GIF', width: 1, height: 1 }
  },
}))
const events: string[] = []
vi.mock('../analytics', () => ({ analyticsOn: false, track: (e: string) => void events.push(e) }))

const { default: App } = await import('../App')
const { encodeSettings } = await import('../state/persist')
const { DEFAULT_PARAMS } = await import('../constants/presets')

const png = (name: string) => new File(['x'], name, { type: 'image/png' })
const gold = () => within(screen.getByRole('group', { name: '받기' })).getAllByRole('button')[0]
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const dialog = () => screen.queryByRole('dialog')
const settle = () => act(() => new Promise<void>((r) => setTimeout(r, 30)))
const openTab = (tab: string) => {
  const details = screen.getByText('세부 설정').closest('details')!
  if (!details.open)
    act(() => {
      details.open = true
      details.dispatchEvent(new Event('toggle'))
    })
  fireEvent.click(screen.getByRole('tab', { name: tab }))
}
async function openScreen() {
  openTab('떨림')
  fireEvent.click(button(/^떨지 않을 곳/))
  await screen.findByRole('dialog')
}
async function paint() {
  await openScreen()
  fireEvent.keyDown(screen.getByRole('application'), { key: 'Enter', code: 'Enter' })
  fireEvent.click(button('다 했어요'))
  await settle()
  expect(dialog()).toBeNull()
}
async function withImage() {
  render(<App />)
  fireEvent.change(screen.getByLabelText('그림 파일'), { target: { files: [png('cat.png')] } })
  await waitFor(() => expect(gold()).toHaveTextContent('GIF 받기'))
}

beforeEach(() => {
  // 400 × 500 화면
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(424)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(524)
  localStorage.clear()
  window.history.replaceState(null, '', '/')
  made.length = 0
  events.length = 0
  gate = null
  opening = null
  URL.createObjectURL = vi.fn(() => 'blob:x')
  URL.revokeObjectURL = vi.fn()
})
afterEach(async () => {
  vi.restoreAllMocks()
  await settle()
})

describe('창', () => {
  it('첫 화면에는 없고, 세부 설정에서 열면 뒤쪽을 막고 단축키와 새 그림을 받지 않는다', async () => {
    await withImage()
    expect(screen.queryByText('떨지 않을 곳')).not.toBeInTheDocument()
    await openScreen()
    expect((gold().closest('header, main')!.parentElement as HTMLElement).inert).toBe(true)
    fireEvent.keyDown(window, { key: 'v' })
    expect(screen.queryByText('떨림 무늬')).not.toBeInTheDocument()
    fireEvent.keyDown(screen.getByRole('application'), { key: 'Enter', code: 'Enter' })
    const drop = createEvent.drop(document.body)
    Object.assign(drop, { dataTransfer: { types: ['Files'], files: [png('dog.png')], dropEffect: 'copy' } })
    fireEvent(document.body, drop)
    // 브라우저가 파일을 열어 페이지를 떠나지도 않는다
    expect(drop.defaultPrevented).toBe(true)
    await settle()
    fireEvent.click(button('다 했어요'))
    await settle()
    // 새 그림이 들어왔다면 칠한 것이 비었다
    expect(screen.getByText(/그림의 \d+%를 칠했어요/)).toBeInTheDocument()
    fireEvent.click(gold())
    await waitFor(() => expect(made).toHaveLength(1))
  })

  it('새 그림을 여는 중에는 열 수 없다', async () => {
    await withImage()
    openTab('떨림')
    let open = () => {}
    opening = new Promise((r) => (open = r))
    fireEvent.change(screen.getByLabelText('그림 파일'), { target: { files: [png('big.png')] } })
    await waitFor(() => expect(button(/^떨지 않을 곳/)).toHaveAttribute('aria-disabled', 'true'))
    fireEvent.click(button(/^떨지 않을 곳/))
    await settle()
    expect(dialog()).toBeNull()
    await act(async () => open())
    await waitFor(() => expect(button(/^떨지 않을 곳/)).not.toHaveAttribute('aria-disabled', 'true'))
  })

  it('뒤로 가기는 창만 닫고 칠한 것은 남는다. 앞으로 가도 창이 다시 열리지 않는다', async () => {
    await withImage()
    await openScreen()
    fireEvent.keyDown(screen.getByRole('application'), { key: 'Enter', code: 'Enter' })
    act(() => window.history.back())
    await waitFor(() => expect(dialog()).toBeNull())
    expect(screen.getByText(/그림의 \d+%를 칠했어요/)).toBeInTheDocument()
    expect(window.history.state).toBeNull()
    const visited: unknown[] = []
    const onPop = () => visited.push(window.history.state)
    window.addEventListener('popstate', onPop)
    act(() => window.history.forward())
    await waitFor(() => expect(visited).toEqual([{ layer: true }, null]))
    window.removeEventListener('popstate', onPop)
    expect(dialog()).toBeNull()
  })

  it('칠하는 중에 주소로 온 링크는 창을 닫고 적용하며, 칠한 것은 남는다', async () => {
    await withImage()
    await openScreen()
    fireEvent.keyDown(screen.getByRole('application'), { key: 'Enter', code: 'Enter' })
    act(() => {
      window.location.hash = '#' + encodeSettings({ params: { ...DEFAULT_PARAMS, strength: 3.3 }, seed: 9 })
    })
    await waitFor(() => expect(dialog()).toBeNull())
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('받은 떨림'))
    expect(screen.getByText(/그림의 \d+%를 칠했어요/)).toBeInTheDocument()
  })
})

describe('칠한 것', () => {
  it('받을 때 넘기고, 고치면 만들어 둔 파일을 비운다. 창만 열었다 닫으면 그대로다', async () => {
    await withImage()
    fireEvent.click(gold())
    await waitFor(() => expect(gold()).toHaveTextContent('다시 받기'))
    expect(made[0].hold).toBeNull()
    expect(events).not.toContain('pin-make')

    await openScreen()
    fireEvent.click(button('다 했어요'))
    await settle()
    expect(gold()).toHaveTextContent('다시 받기')

    await paint()
    expect(gold()).toHaveTextContent('GIF 받기')
    fireEvent.click(gold())
    await waitFor(() => expect(gold()).toHaveTextContent('다시 받기'))
    expect(made[1].hold?.data.some((v) => v === 255)).toBe(true)
    expect(events).toContain('pin-make')
  })

  it('만드는 중에 지우면 바꾸기 전 설정으로 만든 파일이라고 알린다', async () => {
    await withImage()
    await paint()
    let open = () => {}
    gate = new Promise((r) => (open = r))
    fireEvent.click(gold())
    await waitFor(() => expect(made).toHaveLength(1))
    // 만드는 중에는 창을 열 수 없다
    expect(button(/^떨지 않을 곳/)).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(button('모두 지우기'))
    expect(made[0].hold?.data.some((v) => v === 255)).toBe(true)
    await act(async () => open())
    expect(screen.getByText('바꾸기 전 설정으로 만든 파일이에요.')).toBeInTheDocument()
    expect(gold()).toHaveTextContent('GIF 받기')
  })

  it('모두 지우기는 같은 자리에서 되돌린다. 더블클릭의 두 번째는 받지 않는다', async () => {
    await withImage()
    await paint()
    const clear = button('모두 지우기')
    fireEvent.click(clear, { detail: 1 })
    fireEvent.click(button('되돌리기'), { detail: 2 })
    expect(screen.getByText('글자나 배경같이 가만히 둘 곳을 칠해요.')).toBeInTheDocument()
    fireEvent.click(button('되돌리기'), { detail: 1 })
    expect(screen.getByText(/그림의 \d+%를 칠했어요/)).toBeInTheDocument()
  })

  it('처음 설정으로 돌려도 남고, 새 그림을 넣으면 비운다', async () => {
    await withImage()
    await paint()
    openTab('도구')
    fireEvent.click(button(/처음 설정으로/))
    expect(screen.getByText('처음 설정으로 되돌렸어요. 칠한 곳은 그대로예요.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('그림 파일'), { target: { files: [png('dog.png')] } })
    await settle()
    openTab('떨림')
    expect(screen.getByText('글자나 배경같이 가만히 둘 곳을 칠해요.')).toBeInTheDocument()
  })

  it('링크에는 칠한 곳이 들어가지 않는다고 알린다', async () => {
    const writeText = vi.fn(async (_text: string) => {})
    vi.stubGlobal('navigator', Object.assign(navigator, { clipboard: { writeText } }))
    await withImage()
    await paint()
    openTab('도구')
    fireEvent.click(button(/설정 링크 복사/))
    expect(await screen.findByText('설정 링크를 복사했어요. 그림과 칠한 곳은 링크에 들어가지 않아요.')).toBeInTheDocument()
    expect(writeText.mock.calls[0][0]).not.toMatch(/hold|pin/)
    vi.unstubAllGlobals()
  })
})
