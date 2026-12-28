/**
 * 쿠키 없는 방문 통계 (GoatCounter) — 옵트인
 *
 * 빌드 시 VITE_GOATCOUNTER_CODE가 있을 때만 스크립트를 불러온다. 없으면 아무 것도 하지 않는다.
 * 그림과 파일 이름은 보내지 않는다. 스크립트가 보내는 것은 주소·제목·들어온 경로·화면 너비와 기능 이름이다
 * (화면에 알리는 문장: i18n/guide.ts의 stats).
 */

import { GOATCOUNTER_SCRIPT, goatcounterHost } from './csp'

interface GoatCounter {
  count: (vars: { path: string; title?: string; event?: boolean }) => void
}

const HOST = goatcounterHost(import.meta.env.VITE_GOATCOUNTER_CODE)
/** 통계를 켠 빌드인가 */
export const analyticsOn = HOST !== null

export function initAnalytics(): void {
  if (!HOST || typeof document === 'undefined') return
  const s = document.createElement('script')
  s.async = true
  s.src = `${GOATCOUNTER_SCRIPT}/count.js`
  s.dataset.goatcounter = `${HOST}/count`
  document.head.appendChild(s)
}

/** 기능 사용 이벤트 (예: 'generate-GIF'). 통계가 꺼져 있으면 무시 */
export function track(event: string): void {
  if (!HOST) return
  const gc = (window as Window & { goatcounter?: GoatCounter }).goatcounter
  gc?.count?.({ path: event, title: event, event: true })
}
