/**
 * 쿠키 없는 방문 통계 (GoatCounter) — 옵트인
 *
 * 빌드 시 VITE_GOATCOUNTER_CODE가 있을 때만 스크립트를 불러온다. 없으면 아무 것도 하지 않는다.
 * 개인 식별 정보·이미지는 보내지 않고, 페이지 방문과 기능 사용 횟수(이벤트 이름)만 센다.
 */

interface GoatCounter {
  count: (vars: { path: string; title?: string; event?: boolean }) => void
}

const CODE = import.meta.env.VITE_GOATCOUNTER_CODE as string | undefined

export function initAnalytics(): void {
  if (!CODE || typeof document === 'undefined') return
  if (!/^[a-z0-9-]+$/i.test(CODE)) return
  const s = document.createElement('script')
  s.async = true
  s.src = 'https://gc.zgo.at/count.js'
  s.dataset.goatcounter = `https://${CODE}.goatcounter.com/count`
  document.head.appendChild(s)
}

/** 기능 사용 이벤트 (예: 'generate-GIF'). 통계가 꺼져 있으면 무시 */
export function track(event: string): void {
  if (!CODE) return
  const gc = (window as Window & { goatcounter?: GoatCounter }).goatcounter
  gc?.count?.({ path: event, title: event, event: true })
}
