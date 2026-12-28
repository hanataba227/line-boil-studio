/** 설정 링크로 받은 떨림: 안내, 저장과 주소, 돌아가기, 붙여 넣기, 잘린 링크, 앱 안의 브라우저 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ImageFile, ProcessingParams } from '../types'

vi.mock('../hooks/useLivePreview', () => ({ useLivePreview: () => null }))
vi.mock('../hooks/useVariationFrames', async (orig) => ({
  ...(await orig<typeof import('../hooks/useVariationFrames')>()),
  useVariationFrames: () => ({ frames: {}, rendering: false }),
}))
vi.mock('../utils/download', () => ({ saveUrl: () => {}, revokeLater: () => {}, downloadBlob: () => {} }))
vi.mock('../utils/image-file', async (orig) => ({
  ...(await orig<typeof import('../utils/image-file')>()),
  fileToImageFile: async (f: File): Promise<ImageFile> => ({
    name: f.name,
    width: 800,
    height: 1000,
    dpi: null,
    dataUrl: 'data:x',
    format: 'PNG',
  }),
}))
let hold: Promise<void> | null = null
vi.mock('../engine/encoder', async (orig) => ({
  ...(await orig<typeof import('../engine/encoder')>()),
  exportAnimation: async () => {
    await hold
    return { blob: new Blob(['x'.repeat(1200)]), filename: 'a.gif', format: 'GIF', width: 1, height: 1 }
  },
}))
const events: string[] = []
vi.mock('../analytics', () => ({ analyticsOn: false, track: (e: string) => void events.push(e) }))

const { default: App } = await import('../App')
const { SETTINGS_KEY, decodeSettings, encodeSettings, saveSettings } = await import('../state/persist')
const { DEFAULT_PARAMS, PRESETS, START_PARAMS } = await import('../constants/presets')

const preset = (id: string, more: Partial<ProcessingParams> = {}): ProcessingParams => ({
  ...DEFAULT_PARAMS,
  ...PRESETS.find((p) => p.id === id)!.params,
  ...more,
})
const MINE = { params: preset('soft', { outputFormat: 'APNG' }), seed: 7 }
const LINK = { params: preset('flow'), seed: 1000 }
const OTHER = { params: preset('rough'), seed: 2000 }
const hashOf = (s: typeof LINK) => '#' + encodeSettings(s)

const stored = () => {
  const s = decodeSettings(localStorage.getItem(SETTINGS_KEY) ?? '')
  return s && { params: s.params, seed: s.seed }
}
const heading = () => screen.getByRole('heading', { level: 1 })
const gold = () => within(screen.getByRole('group', { name: '받기' })).getAllByRole('button')[0]
const back = () => screen.queryByRole('button', { name: '내 설정으로 돌아가기' })
const radio = (name: RegExp) => screen.getByRole('radio', { name })
const pick = (name: RegExp) => fireEvent.click(radio(name))
const english = () => screen.getByRole('link', { name: 'English' }).getAttribute('href')
const press = (key: string) => fireEvent.keyDown(window, { key })
const settingsTab = (tab: string) => {
  const details = screen.getByText('세부 설정').closest('details')!
  if (!details.open)
    act(() => {
      details.open = true
      details.dispatchEvent(new Event('toggle'))
    })
  fireEvent.click(screen.getByRole('tab', { name: tab }))
}
const open = (hash = hashOf(LINK)) => {
  window.history.replaceState(null, '', '/' + hash)
  return render(<App />)
}
/** 주소창에 붙여 넣기. 브라우저가 알리는 때까지 기다린다 */
const go = async (hash: string) => {
  await act(async () => {
    window.history.pushState(null, '', '/' + hash)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
}
const putImage = async () => {
  fireEvent.change(screen.getByLabelText('그림 파일'), { target: { files: [new File(['x'], 'cat.png', { type: 'image/png' })] } })
  await waitFor(() => expect(gold()).toHaveTextContent(/받기$/))
}
const RECEIVED = '받은 떨림이에요. 내 그림도 이렇게 움직여요.'
const USUAL = '그림 한 장을 넣으면 선이 살아 움직여요.'

beforeEach(() => {
  localStorage.clear()
  events.length = 0
  hold = null
  URL.createObjectURL = vi.fn(() => 'blob:x')
  URL.revokeObjectURL = vi.fn()
  window.history.replaceState(null, '', '/')
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('구경하는 동안', () => {
  it('받은 떨림이라고 알리고, 저장하지 않고, 주소와 언어 링크에 링크를 남긴다', async () => {
    saveSettings(MINE)
    open()
    expect(heading()).toHaveTextContent(RECEIVED)
    expect(radio(/^흐르듯이/)).toBeChecked()
    expect(stored()).toEqual(MINE)
    expect(window.location.hash).toBe(hashOf(LINK))
    expect(english()).toBe('./en/' + hashOf(LINK))

    // 그림을 넣고 받아도 손댄 것이 아니다
    await putImage()
    expect(heading().textContent).toMatch(/받은 떨림이에요\.$/)
    await act(async () => void fireEvent.click(gold()))
    expect(gold()).toHaveTextContent('다시 받기')
    expect(events).toEqual(['generate-GIF', 'purpose-default', 'link-make'])
    expect(stored()).toEqual(MINE)
    expect(window.location.hash).toBe(hashOf(LINK))
    expect(back()).toBeInTheDocument()
  })

  it('처음 온 사람과 구경만 했던 사람에게는 돌아가기가 없다', () => {
    const first = open()
    expect(heading()).toHaveTextContent(RECEIVED)
    expect(back()).not.toBeInTheDocument()
    expect(stored()).toBeNull()
    first.unmount()
    saveSettings({ params: START_PARAMS, seed: 5 })
    open()
    expect(back()).not.toBeInTheDocument()
  })

  it('내가 만든 링크를 내가 열면 알리지 않는다', () => {
    saveSettings(LINK)
    open()
    expect(heading()).toHaveTextContent(USUAL)
    expect(back()).not.toBeInTheDocument()
  })

  it('비교에서 지금과 같은 칸을 골라도 손댄 것이 아니다', () => {
    saveSettings(MINE)
    open()
    press('v')
    press('1')
    expect(stored()).toEqual(MINE)
    expect(heading()).toHaveTextContent(RECEIVED)
  })
})

describe('손댄 뒤', () => {
  it('다시 뽑으면 안내가 사라지고, 저장하고, 주소와 언어 링크를 정리한다', () => {
    saveSettings(MINE)
    open()
    press('r')
    expect(heading()).toHaveTextContent(USUAL)
    expect(back()).not.toBeInTheDocument()
    expect(stored()?.params).toEqual(LINK.params)
    expect(stored()?.seed).not.toBe(LINK.seed)
    expect(window.location.hash).toBe('')
    expect(english()).toBe('./en/')
  })

  it('다른 떨림을 골랐다가 받은 떨림을 다시 고르면 안내는 돌아오지만 계속 저장한다', () => {
    saveSettings(MINE)
    open()
    pick(/^강하게/)
    expect(heading()).toHaveTextContent(USUAL)
    pick(/^흐르듯이/)
    expect(heading()).toHaveTextContent(RECEIVED)
    expect(stored()).toEqual(LINK)
    expect(window.location.hash).toBe('')
    expect(english()).toBe('./en/')
    // 저장된 원래 설정은 지워졌지만 화면이 기억하고 있다
    fireEvent.click(back()!)
    expect(stored()).toEqual(MINE)
  })

  it('형식만 바꾸면 저장하지만 받은 떨림이라는 안내는 남는다', () => {
    saveSettings(MINE)
    open()
    settingsTab('파일')
    fireEvent.click(screen.getByRole('radio', { name: 'APNG' }))
    expect(heading()).toHaveTextContent(RECEIVED)
    expect(stored()).toEqual({ ...LINK, params: { ...LINK.params, outputFormat: 'APNG' } })
    expect(window.location.hash).toBe('')
    expect(back()).toBeInTheDocument()
  })
})

describe('내 설정으로 돌아가기', () => {
  it('떨림, 무늬, 파일 설정이 모두 돌아오고 받은 링크를 잊는다', async () => {
    saveSettings(MINE)
    open()
    await putImage()
    fireEvent.click(back()!)
    expect(radio(/^부드럽게/)).toBeChecked()
    expect(gold()).toHaveTextContent('APNG 받기')
    expect(gold()).toHaveFocus()
    expect(screen.getByRole('status')).toHaveTextContent('내 설정으로 돌아왔어요.')
    expect(stored()).toEqual(MINE)
    expect(window.location.hash).toBe('')
    expect(heading()).toHaveTextContent(USUAL)
    expect(back()).not.toBeInTheDocument()
    // 받은 떨림과 같은 떨림을 골라도 받은 것으로 보지 않는다
    pick(/^흐르듯이/)
    expect(heading()).toHaveTextContent(USUAL)
    expect(stored()?.params).toEqual({ ...LINK.params, outputFormat: 'APNG' })
  })

  it('구경하는 사이 다른 탭에서 바꾼 설정으로 돌아간다. 읽을 수 없으면 기억한 설정으로', () => {
    saveSettings(MINE)
    const first = open()
    saveSettings(OTHER)
    fireEvent.click(back()!)
    expect(stored()).toEqual(OTHER)
    first.unmount()

    saveSettings(MINE)
    open()
    localStorage.clear()
    fireEvent.click(back()!)
    expect(stored()).toEqual(MINE)
  })

  it('파일 설정만 다른 링크에서도 나온다', () => {
    saveSettings(MINE)
    open(hashOf({ ...MINE, params: { ...MINE.params, outputFormat: 'GIF' } }))
    expect(back()).toBeInTheDocument()
  })

  it('되살아난 화면은 그사이 저장된 설정을 다시 읽는다', () => {
    open()
    expect(back()).not.toBeInTheDocument()
    saveSettings(OTHER)
    act(() => void window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true })))
    expect(back()).toBeInTheDocument()
    expect(stored()).toEqual(OTHER)
  })
})

describe('열려 있는 화면에 붙여 넣은 링크', () => {
  it('그림은 두고 바로 바꾸며, 뒤로 가면 원래 설정으로 돌아온다', async () => {
    saveSettings(MINE)
    open('')
    await putImage()
    await go(hashOf(LINK))
    expect(radio(/^흐르듯이/)).toBeChecked()
    expect(gold()).toHaveTextContent('GIF 받기')
    expect(screen.getByRole('status')).toHaveTextContent('받은 떨림으로 바꿨어요.')
    expect(stored()).toEqual(MINE)
    expect(window.location.hash).toBe(hashOf(LINK))
    await go('')
    expect(radio(/^부드럽게/)).toBeChecked()
    expect(screen.getByRole('status')).toHaveTextContent('내 설정으로 돌아왔어요.')
    expect(stored()).toEqual(MINE)
  })

  it('비교 화면이 열려 있으면 닫는다. 그래도 손댄 것이 아니다', async () => {
    saveSettings(MINE)
    open('')
    press('v')
    screen.getByRole('button', { name: '무늬 1 고르기' }).focus()
    await go(hashOf(LINK))
    expect(screen.queryByRole('button', { name: '무늬 1 고르기' })).not.toBeInTheDocument()
    expect(stored()).toEqual(MINE)
    expect(window.location.hash).toBe(hashOf(LINK))
    expect(heading()).toHaveTextContent(RECEIVED)
    press('v')
    await go('')
    expect(stored()).toEqual(MINE)
  })

  it('이어서 또 붙여 넣어도 처음의 내 설정으로 돌아간다', async () => {
    saveSettings(MINE)
    open('')
    await go(hashOf(LINK))
    await go(hashOf(OTHER))
    expect(radio(/^거친 손맛/)).toBeChecked()
    fireEvent.click(back()!)
    expect(stored()).toEqual(MINE)
  })

  it('손댄 뒤에 붙여 넣으면 손댄 설정이 내 설정이고, 손댄 뒤의 뒤로 가기는 아무것도 하지 않는다', async () => {
    saveSettings(MINE)
    open()
    pick(/^선만 떨기/)
    const changed = stored()
    await go(hashOf(OTHER))
    expect(stored()).toEqual(changed)
    fireEvent.click(back()!)
    expect(stored()).toEqual(changed)
    await go(hashOf(LINK))
    pick(/^강하게/)
    const again = stored()
    await go('')
    expect(stored()).toEqual(again)
    expect(radio(/^강하게/)).toBeChecked()
  })

  it('지금 설정과 완전히 같은 링크이면 아무 말도 하지 않는다', async () => {
    saveSettings(MINE)
    open('')
    await go(hashOf(MINE))
    expect(screen.getByRole('status')).not.toHaveTextContent('받은 떨림')
    expect(heading()).toHaveTextContent(USUAL)
  })

  it('여러 장 한꺼번에 창이 열려 있으면 닫을 때 적용한다', async () => {
    saveSettings(MINE)
    open('')
    settingsTab('도구')
    fireEvent.click(screen.getByRole('button', { name: /^여러 장 한꺼번에/ }))
    const dialog = await screen.findByRole('dialog')
    await go(hashOf(LINK))
    expect(within(dialog).getByText(/^지금 설정: 부드럽게/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: '닫기' }))
    await waitFor(() => expect(radio(/^흐르듯이/)).toBeChecked())
    expect(stored()).toEqual(MINE)
    expect(screen.getByRole('status')).toHaveTextContent('받은 떨림으로 바꿨어요.')
  })

  it('만드는 중에 붙여 넣으면 누른 순간의 설정으로 끝내고, 그 파일은 받은 떨림으로 세지 않는다', async () => {
    saveSettings(MINE)
    open('')
    await putImage()
    let done = () => {}
    hold = new Promise((r) => (done = r))
    fireEvent.click(gold())
    await go(hashOf(LINK))
    await act(async () => done())
    expect(screen.getByRole('status')).toHaveTextContent('바꾸기 전 설정으로 만든 파일이에요.')
    expect(events).not.toContain('link-make')
    expect(events).toContain('generate-APNG')
  })

  it('사용법 주소로 옮겨도 받은 떨림이 남는다', async () => {
    saveSettings(MINE)
    open()
    await go('#guide')
    expect(window.location.hash).toBe(hashOf(LINK))
    expect(heading()).toHaveTextContent(RECEIVED)
    expect(screen.getByText('자세한 사용법과 단축키').closest('details')).toHaveAttribute('open')
  })
})

describe('잘리거나 읽을 수 없는 링크', () => {
  const TAIL = '링크가 중간에 잘려서 원래 떨림과 다를 수 있어요. 링크를 다시 받아 열어 주세요.'
  const BROKEN = '링크가 중간에 잘려서 읽을 수 없어요. 링크를 다시 받아 열어 주세요.'
  const UNREADABLE = '이 링크는 읽을 수 없어요. 링크를 다시 받아 열어 주세요.'

  it('끝이 잘렸으면 적용하고 알린다. 원래 설정으로 돌아갈 수 있다', () => {
    saveSettings(MINE)
    const raw = hashOf(LINK).slice(0, -3)
    open(raw)
    expect(screen.getByRole('alert')).toHaveTextContent(TAIL)
    expect(radio(/^흐르듯이/)).toBeChecked()
    expect(heading()).toHaveTextContent(USUAL)
    expect(stored()).toEqual(MINE)
    // 온전한 것처럼 바꾸지 않고 받은 그대로 붙인다
    expect(english()).toBe('./en/' + raw)
    fireEvent.click(back()!)
    expect(screen.getByRole('alert')).toBeEmptyDOMElement()
    expect(stored()).toEqual(MINE)
  })

  it('떨림 값이 빠졌거나 읽을 수 없으면 내 설정 그대로 두고 주소를 지운다', () => {
    for (const [hash, text] of [
      [hashOf(LINK).split('&lo=')[0], BROKEN],
      ['#v=2&lo=0', UNREADABLE],
      ['#v%3D1%26lo%3D0', UNREADABLE],
    ]) {
      saveSettings(MINE)
      const { unmount } = open(hash)
      expect(screen.getByRole('alert')).toHaveTextContent(text)
      expect(radio(/^부드럽게/)).toBeChecked()
      expect(screen.queryByText(/예전 방식으로 계산한/)).not.toBeInTheDocument()
      expect(window.location.hash).toBe('')
      expect(stored()).toEqual(MINE)
      unmount()
    }
  })

  it('받은 떨림을 보는 중에 읽을 수 없는 링크를 붙여 넣으면 받은 떨림과 주소가 남는다', async () => {
    saveSettings(MINE)
    open()
    await go('#v=1&f=3')
    expect(screen.getByRole('alert')).toHaveTextContent(BROKEN)
    expect(window.location.hash).toBe(hashOf(LINK))
    expect(heading()).toHaveTextContent(RECEIVED)
    // 같은 링크를 다시 붙여 넣어도 알아챈다
    await go('#v=1&f=3')
    expect(screen.getByRole('alert')).toHaveTextContent(BROKEN)
    expect(stored()).toEqual(MINE)
  })

  it.each([
    ['끝이 잘린 링크', () => hashOf(LINK).slice(0, -3), TAIL],
    ['읽을 수 없는 링크', () => '#v=2', UNREADABLE],
  ])('만드는 중에 붙여 넣은 %s: 다 만들어져도 안내가 남는다', async (_name, hash, text) => {
    saveSettings(MINE)
    open('')
    await putImage()
    let done = () => {}
    hold = new Promise((r) => (done = r))
    fireEvent.click(gold())
    await go(hash())
    await act(async () => done())
    expect(gold()).toHaveTextContent(/받기$/)
    expect(screen.getByRole('alert')).toHaveTextContent(text)
  })

  it('MP4를 만들 수 없는 브라우저: GIF로 바꾼 것은 손댄 것이 아니다', async () => {
    saveSettings(MINE)
    const mp4 = hashOf({ ...LINK, params: { ...LINK.params, outputFormat: 'MP4' } })
    const { unmount } = open(mp4)
    expect(screen.getByRole('status')).toHaveTextContent('이 브라우저에서는 MP4를 만들 수 없어 GIF로 바꿨어요.')
    expect(heading()).toHaveTextContent(RECEIVED)
    expect(stored()).toEqual(MINE)
    expect(english()).toBe('./en/' + mp4)
    unmount()
    // 잘림 안내가 먼저다
    open(mp4.slice(0, -2))
    expect(screen.getByRole('alert')).toHaveTextContent(TAIL)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('저장된 MP4 설정은 GIF로 바꾸고 알린다', () => {
    saveSettings({ ...MINE, params: { ...MINE.params, outputFormat: 'MP4' } })
    open('')
    expect(screen.getByRole('status')).toHaveTextContent('GIF로 바꿨어요.')
    expect(stored()?.params.outputFormat).toBe('GIF')
  })
})

describe('앱 안의 브라우저', () => {
  const IN_APP = '이 앱 안에서는 저장되지 않을 수 있어요. 메뉴에서 다른 브라우저로 열어 주세요.'
  beforeEach(() => void vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mobile Safari/537.36 KAKAOTALK 11.0'))

  it('넣기 전, 버튼 설명, 만든 뒤에 저장되지 않을 수 있다고 알린다', async () => {
    open('')
    expect(screen.getByRole('status')).toHaveTextContent(IN_APP)
    expect(gold()).toHaveAccessibleDescription(expect.stringContaining(IN_APP))
    await putImage()
    expect(gold()).toHaveAccessibleDescription('')
    await act(async () => void fireEvent.click(gold()))
    expect(screen.getByRole('status').textContent).toBe('다 만들었어요 · 1KB. 저장되지 않았다면 다른 브라우저로 열어 주세요.')
  })

  it('받은 떨림 문장은 짧고, 손댄 뒤에도 주소가 남으며, 돌아가면 정리한다', () => {
    saveSettings(MINE)
    const first = open()
    expect(heading().textContent).toMatch(/받은 떨림이에요\.$/)
    pick(/^선만 떨기/)
    const changed = stored()
    expect(changed).not.toEqual(MINE)
    expect(window.location.hash).toBe(hashOf(LINK))
    expect(english()).toBe('./en/')
    first.unmount()
    // 새로 고침
    render(<App />)
    expect(radio(/^흐르듯이/)).toBeChecked()
    fireEvent.click(back()!)
    expect(stored()).toEqual(changed)
    expect(window.location.hash).toBe('')
  })
})
