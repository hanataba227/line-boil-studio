export function matches(query: string): boolean {
  return typeof matchMedia === 'function' && matchMedia(query).matches
}

/** 기기에서 "움직임 줄이기"를 켰는가 */
export function reducedMotion(): boolean {
  return matches('(prefers-reduced-motion: reduce)')
}

export function scrollToElement(el: Element | null | undefined): void {
  el?.scrollIntoView?.({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' })
}
