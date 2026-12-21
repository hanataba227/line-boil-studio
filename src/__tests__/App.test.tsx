import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import App from '../App'
import { SETTINGS_KEY, decodeSettings } from '../state/persist'

const savedSeed = () => decodeSettings(localStorage.getItem(SETTINGS_KEY) ?? '')?.seed

describe('App 단축키 (C4)', () => {
  beforeEach(() => localStorage.clear())

  it('R 키로 다시 섞기 (시드 변경 → 저장)', () => {
    render(<App />)
    const before = savedSeed()
    fireEvent.keyDown(window, { key: 'r' })
    expect(savedSeed()).not.toBe(before)
  })

  it('입력 칸에 타이핑 중에는 R이 동작하지 않는다', () => {
    render(<App />)
    fireEvent.click(screen.getByText('+ 새 프리셋 만들기'))
    const before = savedSeed()
    fireEvent.keyDown(screen.getByPlaceholderText('프리셋 이름 입력'), { key: 'r' })
    expect(savedSeed()).toBe(before)
  })

  it('이미지 없이 Ctrl+Enter를 누르면 안내 오류', () => {
    render(<App />)
    fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true })
    expect(screen.getByRole('alert')).toHaveTextContent('이미지를 먼저 업로드')
  })
})
