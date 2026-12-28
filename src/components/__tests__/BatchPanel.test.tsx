import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { DEFAULT_PARAMS } from '../../constants/presets'
import type { ProcessingParams } from '../../types'

const downloads: string[] = []
vi.mock('../../utils/download', () => ({ downloadBlob: (_b: Blob, name: string) => downloads.push(name) }))
vi.mock('../../utils/image-file', () => ({
  fileToImageFile: async (f: File) => ({ name: f.name, width: 4, height: 4, dpi: null, dataUrl: `data:${f.name}`, format: 'PNG' }),
}))
// 미리보기 렌더는 훅 테스트에서 따로 확인 — 여기서는 프레임 없이
vi.mock('../../hooks/useVariationFrames', () => ({ useVariationFrames: () => ({ frames: {}, rendering: false }) }))
vi.mock('../../engine/batch', async () => {
  const actual = await vi.importActual<typeof import('../../engine/batch')>('../../engine/batch')
  return {
    ...actual,
    zipBatch: async (outs: { name: string }[]) => ({ blob: new Blob(['z']), filename: `zip:${outs.map((o) => o.name).join('+')}` }),
    exportOne: async (file: File, _p: ProcessingParams, _s: number, _m: unknown, opts: { onProgress?: (p: number) => void }) => {
      opts.onProgress?.(1)
      if (file.name.startsWith('bad')) throw new actual.BatchItemError('memory', 'oom')
      const name = file.name.replace(/\.[^.]+$/, '')
      const blob = new Blob([name])
      if (name.startsWith('big')) Object.defineProperty(blob, 'size', { value: 6_000_000 })
      return { name, blob, filename: `lineboil_${name}_T.gif`, format: 'GIF' as const }
    },
  }
})

const { default: BatchPanel } = await import('../BatchPanel')

const files = (...names: string[]) => names.map((n) => new File([n], n, { type: 'image/png' }))
function setup(params: Partial<ProcessingParams> = {}, inApp = false, painted = false) {
  const onClose = vi.fn()
  render(<BatchPanel inApp={inApp} painted={painted} returnTo={{ current: null }} params={{ ...DEFAULT_PARAMS, ...params }} seed={1} summary="현재 설정: 섬세하게 · GIF · 원본 (100%)" onClose={onClose} />)
  const add = (list: File[]) => fireEvent.change(screen.getByLabelText('한꺼번에 만들 그림 파일'), { target: { files: list } })
  const rows = () => within(screen.getByRole('list', { name: '대기열' })).getAllByRole('listitem')
  return { onClose, add, rows }
}

beforeEach(() => {
  downloads.length = 0
})

describe('BatchPanel', () => {
  it('앱 안에서는 받을 것이 생기면 저장되지 않았을 때 할 일을 알린다', async () => {
    const { add } = setup({}, true)
    add(files('a.png'))
    expect(screen.queryByText('저장되지 않았다면 다른 브라우저로 열어 주세요.')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '1장 만들기' }))
    expect(await screen.findByText('저장되지 않았다면 다른 브라우저로 열어 주세요.')).toBeInTheDocument()
  })

  it('지금 그림에 떨지 않을 곳을 칠해 두었을 때만 여기에는 들어가지 않는다고 알린다', () => {
    setup({}, false, true)
    expect(screen.getByText('칠한 곳은 지금 그림에만 쓰고, 여기에는 들어가지 않아요.')).toBeInTheDocument()
  })

  it('비어 있으면 안내와 파일 고르기, 현재 설정 요약', () => {
    setup()
    expect(screen.getByRole('dialog', { name: '여러 장 한꺼번에' })).toBeInTheDocument()
    expect(screen.getByText(/끌어다 놓거나/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '파일 고르기' })).toBeInTheDocument()
    expect(screen.getByText('현재 설정: 섬세하게 · GIF · 원본 (100%)')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /만들기$/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/칠한 곳/)).not.toBeInTheDocument()
  })

  it('파일을 고르면 대기열에 보이고 바로 처리하지 않는다, 첫 파일 미리보기는 빼면 다음 파일로', async () => {
    const { add, rows } = setup()
    add(files('a.png', 'b.png'))
    expect(rows()).toHaveLength(2)
    expect(within(rows()[0]).getByText('대기')).toBeInTheDocument()
    expect(screen.getByText('2 / 30장')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '2장 만들기' })).toBeEnabled()
    expect(screen.getByText('미리보기: a.png')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'a.png 빼기' }))
    expect(rows()).toHaveLength(1)
    expect(screen.getByText('미리보기: b.png')).toBeInTheDocument()
  })

  it('30장을 넘게 고르면 빠진 장 수를 알려 준다', () => {
    const { add, rows } = setup()
    add(files(...Array.from({ length: 33 }, (_, i) => `f${i}.png`)))
    expect(rows()).toHaveLength(30)
    expect(screen.getByText('한 번에 30장까지 넣을 수 있어요. 3장은 빠졌어요.')).toBeInTheDocument()
  })

  it('끝난 줄에 받는 파일의 크기가 나오고, X용이면 큰 파일을 알려 준다', async () => {
    const { add, rows } = setup({ outputScale: 'long1080' })
    add(files('big.png', 'cat.png'))
    expect(rows()[0]).not.toHaveTextContent('받는 파일')
    fireEvent.click(screen.getByRole('button', { name: '2장 만들기' }))
    await waitFor(() => expect(screen.getAllByText('완료')).toHaveLength(2))
    expect(rows()[0]).toHaveTextContent('받는 파일 5.7MB · X 앱에는 클 수 있어요')
    expect(rows()[1]).toHaveTextContent('받는 파일 3B')
    expect(rows()[1]).not.toHaveTextContent('X 앱')
  })

  it('처리하면 상태가 바뀌고, 실패는 이유를 보여 주며, 파일별·전체 ZIP 받기와 실패만 다시', async () => {
    const { add, rows } = setup()
    add(files('a.png', 'bad.png', 'c.png'))
    fireEvent.click(screen.getByRole('button', { name: '3장 만들기' }))
    await waitFor(() => expect(screen.getByRole('button', { name: '전체 ZIP 받기 (2장)' })).toBeInTheDocument())
    expect(rows().map((r) => r.querySelector('[data-status]')?.getAttribute('data-status'))).toEqual(['done', 'failed', 'done'])
    expect(within(rows()[1]).getByText('메모리가 부족해요. 크기를 줄여 보세요.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '실패한 1장 다시' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'c.png 받기' }))
    expect(downloads).toEqual(['lineboil_c_T.gif'])
    fireEvent.click(screen.getByRole('button', { name: '전체 ZIP 받기 (2장)' }))
    await waitFor(() => expect(downloads).toEqual(['lineboil_c_T.gif', 'zip:a+c']))
    expect(screen.getByRole('button', { name: 'bad.png 다시 만들기' })).toBeInTheDocument()
  })

  it('시작하고 끝나도 포커스가 창에 남고(다른 버튼으로 옮기지 않음), 끝난 수와 실패 수를 알린다', async () => {
    const { add } = setup()
    add(files('a.png', 'bad.png'))
    const start = screen.getByRole('button', { name: '2장 만들기' })
    start.focus()
    fireEvent.click(start)
    expect(screen.getByRole('dialog')).toHaveFocus()
    await screen.findByRole('button', { name: '전체 ZIP 받기 (1장)' })
    expect(screen.getByRole('dialog')).toHaveFocus()
    expect(screen.getByText('2 / 2장 끝났어요 · 실패 1')).toHaveAttribute('role', 'status')
  })

  it('빼기와 다시 만들기를 누르면 포커스가 다음 줄의 같은 버튼으로 간다', async () => {
    const { add } = setup()
    const press = (name: string) => {
      const b = screen.getByRole('button', { name })
      b.focus()
      fireEvent.click(b)
    }
    add(files('a.png', 'bad1.png', 'bad2.png'))
    press('a.png 빼기')
    expect(screen.getByRole('button', { name: 'bad1.png 빼기' })).toHaveFocus()
    press('bad2.png 빼기')
    expect(screen.getByRole('button', { name: 'bad1.png 빼기' })).toHaveFocus()
    press('bad1.png 빼기')
    expect(screen.getByRole('dialog')).toHaveFocus()

    add(files('bad1.png', 'bad2.png'))
    press('2장 만들기')
    await screen.findByRole('button', { name: '실패한 2장 다시' })
    press('bad1.png 다시 만들기')
    expect(screen.getByRole('button', { name: 'bad2.png 다시 만들기' })).toHaveFocus()
  })

  it('더블클릭해도 시작하자마자 취소되지 않고, 배경은 왼쪽 버튼으로만 닫힌다', async () => {
    const { add, onClose } = setup()
    add(files('a.png', 'b.png'))
    fireEvent.click(screen.getByRole('button', { name: '2장 만들기' }), { detail: 1 })
    fireEvent.click(screen.getByRole('button', { name: '취소' }), { detail: 2 })
    expect(await screen.findByRole('button', { name: '전체 ZIP 받기 (2장)' })).toBeInTheDocument()
    fireEvent.mouseDown(screen.getByRole('dialog').parentElement!, { button: 2 })
    expect(onClose).not.toHaveBeenCalled()
  })

  it('결과가 없으면 바로 닫고, 결과가 있으면 한 번 확인한다', async () => {
    const confirm = vi.spyOn(window, 'confirm')
    const first = setup()
    fireEvent.click(screen.getByRole('button', { name: '닫기' }))
    expect(first.onClose).toHaveBeenCalledTimes(1)
    expect(confirm).not.toHaveBeenCalled()

    first.add(files('a.png'))
    fireEvent.click(screen.getByRole('button', { name: '1장 만들기' }))
    await waitFor(() => expect(screen.getByRole('button', { name: '전체 ZIP 받기 (1장)' })).toBeInTheDocument())
    confirm.mockReturnValueOnce(false)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(confirm).toHaveBeenCalledWith('만든 결과가 사라져요. 닫을까요?')
    expect(first.onClose).toHaveBeenCalledTimes(1)
    confirm.mockReturnValueOnce(true)
    fireEvent.click(screen.getByRole('button', { name: '닫기' }))
    expect(first.onClose).toHaveBeenCalledTimes(2)
    confirm.mockRestore()
  })
})
