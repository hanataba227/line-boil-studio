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
})
