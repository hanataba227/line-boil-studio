/**
 * 단축키 — Space 일시정지/재생, R 다시 제작하기, V 비교, 1~9 칸 고르기,
 * O 누르고 있는 동안 원본, Ctrl(⌘)+Enter 받기, Esc 취소
 *
 * 비교 화면에서 R은 화면의 "새로 섞기"와 같은 일을 한다. 누르고 있어도 한 번만 한다.
 * 떨림 목록과 슬라이더가 진짜 input이라, 글자를 입력하는 칸에서만 막는다 (utils/focus).
 */

import { useEffect, useRef } from 'react'
import { isTyping, ownsSpace } from '../utils/focus'

export interface ShortcutActions {
  /** 일괄 처리 창이 열려 있으면 본 화면 단축키를 쓰지 않는다 */
  disabled: boolean
  processing: boolean
  /** 비교 화면의 칸 수 (닫혀 있으면 0) */
  cells: number
  togglePlay: () => void
  reroll: () => void
  /** 비교 화면의 새로 섞기 */
  mix: () => void
  toggleCompare: () => void
  /** 누르고 있는 동안 원본 */
  showOriginal: (on: boolean) => void
  applyCell: (index: number) => void
  get: () => void
  cancel: () => void
}

export function useShortcuts(actions: ShortcutActions): void {
  const latest = useRef(actions)
  latest.current = actions
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = latest.current
      if (k.disabled || e.defaultPrevented) return
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        k.get()
        return
      }
      if (e.key === 'Escape') {
        if (k.processing) k.cancel()
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return
      const key = e.key.toLowerCase()
      if (key === ' ') {
        if (ownsSpace(e.target)) return
        e.preventDefault()
        if (!e.repeat) k.togglePlay()
      } else if (key === 'r' || key === 'v') {
        if (e.repeat) return
        if (key === 'v') k.toggleCompare()
        else if (k.cells > 0) k.mix()
        else k.reroll()
      } else if (key === 'o') {
        if (!e.repeat) k.showOriginal(true)
      } else if (/^[1-9]$/.test(key) && Number(key) <= k.cells) k.applyCell(Number(key) - 1)
    }
    // 누르는 사이 창이 열리거나 포커스가 옮겨 가도 원본이 남지 않게, 떼는 것은 어디서나 받는다
    const release = () => latest.current.showOriginal(false)
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'o') release()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', release)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', release)
    }
  }, [])
}
