import { describe, expect, it, vi } from 'vitest'
import { fireEvent, renderHook } from '@testing-library/react'
import { useShortcuts, type ShortcutActions } from '../useShortcuts'

function setup(more: Partial<ShortcutActions> = {}) {
  const k = {
    disabled: false,
    processing: false,
    cells: 0,
    togglePlay: vi.fn(),
    reroll: vi.fn(),
    mix: vi.fn(),
    toggleCompare: vi.fn(),
    showOriginal: vi.fn(),
    applyCell: vi.fn(),
    get: vi.fn(),
    cancel: vi.fn(),
    ...more,
  }
  renderHook(() => useShortcuts(k))
  return k
}
const press = (key: string, repeat = false) => fireEvent.keyDown(window, { key, repeat })

describe('useShortcuts', () => {
  it('R과 V는 누르고 있어도 한 번만 한다', () => {
    const k = setup()
    for (const key of ['r', 'v', ' ']) {
      press(key)
      for (let i = 0; i < 20; i++) press(key, true)
    }
    expect(k.reroll).toHaveBeenCalledTimes(1)
    expect(k.toggleCompare).toHaveBeenCalledTimes(1)
    expect(k.togglePlay).toHaveBeenCalledTimes(1)
  })

  it('비교 화면이 열려 있으면 R은 새로 섞기다', () => {
    const k = setup({ cells: 4 })
    press('R')
    expect(k.mix).toHaveBeenCalledTimes(1)
    expect(k.reroll).not.toHaveBeenCalled()
  })

  it('O는 누르고 있는 동안만 원본이다', () => {
    const k = setup()
    press('o')
    press('o', true)
    expect(k.showOriginal).toHaveBeenCalledTimes(1)
    expect(k.showOriginal).toHaveBeenLastCalledWith(true)
    fireEvent.keyUp(window, { key: 'x' })
    expect(k.showOriginal).toHaveBeenCalledTimes(1)
    fireEvent.keyUp(window, { key: 'O' })
    expect(k.showOriginal).toHaveBeenLastCalledWith(false)

    // 누른 채 다른 창으로 옮기면 떼는 것을 받지 못한다
    press('o')
    fireEvent.blur(window)
    expect(k.showOriginal).toHaveBeenLastCalledWith(false)
  })

  it('다른 창이 열려 있거나 Ctrl과 함께 누르거나 글자를 적는 중이면 원본을 보이지 않는다', () => {
    const off = setup({ disabled: true })
    press('o')
    expect(off.showOriginal).not.toHaveBeenCalled()
    const k = setup()
    fireEvent.keyDown(window, { key: 'o', ctrlKey: true })
    const input = document.body.appendChild(document.createElement('input'))
    fireEvent.keyDown(input, { key: 'o' })
    input.remove()
    expect(k.showOriginal).not.toHaveBeenCalled()
  })
})
