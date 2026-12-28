/** 키보드 입력이 어느 부품의 것인지 판정한다 (단축키·붙여넣기 공용) */

const NOT_TEXT = new Set(['radio', 'checkbox', 'range', 'button', 'submit', 'reset', 'file', 'color', 'image'])

/** 글자를 입력하거나 목록에서 고르는 칸 — 단축키와 그림 붙여넣기를 막는다 */
export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target instanceof HTMLInputElement) return !NOT_TEXT.has(target.type)
  return target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || target.isContentEditable
}

/**
 * Space가 그 부품의 동작인가. 버튼, 접는 줄, 체크박스, 아직 고르지 않은 라디오가 해당한다.
 * 이미 고른 라디오와 슬라이더에서는 Space가 하는 일이 없으므로 멈추기로 쓴다.
 */
export function ownsSpace(target: EventTarget | null): boolean {
  if (target instanceof HTMLInputElement) {
    if (target.type === 'range') return false
    return target.type === 'radio' ? !target.checked : true
  }
  return target instanceof HTMLElement && !!target.closest('button, summary, [role="button"]')
}
