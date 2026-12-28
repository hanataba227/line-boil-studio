/**
 * 콘텐츠 보안 정책 — 페이지가 다른 서버와 주고받지 못하게 브라우저에 알린다.
 * 빌드할 때 vite.config.ts가 HTML 맨 앞에 넣는다 (GitHub Pages에서는 응답 헤더를 쓸 수 없다).
 * Worker에는 blob: 주소로 시작할 때만 적용된다 (engine/frame-client.ts).
 */

export const GOATCOUNTER_SCRIPT = 'https://gc.zgo.at'

/** 통계 코드가 올바르면 집계 주소. 비어 있거나 잘못됐으면 null (통계를 쓰지 않는다) */
export function goatcounterHost(code: string | undefined): string | null {
  return code && /^[a-z0-9-]+$/i.test(code) ? `https://${code}.goatcounter.com` : null
}

export function contentSecurityPolicy(goatcounterCode?: string): string {
  const host = goatcounterHost(goatcounterCode)
  const script = host ? ` ${GOATCOUNTER_SCRIPT}` : ''
  // 집계는 sendBeacon(connect-src)으로 보내고, 안 되면 그림 주소(img-src)로 보낸다
  const send = host ? ` ${host}` : ''
  return [
    "default-src 'self'",
    `script-src 'self'${script}`,
    `connect-src 'self'${send}`,
    `img-src 'self' blob: data:${send}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ')
}
