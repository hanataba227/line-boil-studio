import { describe, it, expect } from 'vitest'
import { contentSecurityPolicy, goatcounterHost } from '../csp'

const part = (policy: string, name: string) => policy.split('; ').find((p) => p.startsWith(name + ' '))

describe('보안 정책', () => {
  it('통계가 꺼져 있으면 다른 서버가 하나도 없다', () => {
    for (const code of [undefined, '', 'bad code; img-src *']) {
      expect(goatcounterHost(code)).toBeNull()
      expect(contentSecurityPolicy(code)).not.toMatch(/https?:|\*|unsafe/)
    }
    expect(part(contentSecurityPolicy(), 'connect-src')).toBe("connect-src 'self'")
    expect(part(contentSecurityPolicy(), 'worker-src')).toBe("worker-src 'self' blob:")
  })

  it('통계를 켜면 스크립트와 보내는 곳만 더한다', () => {
    const policy = contentSecurityPolicy('my-code')
    expect(part(policy, 'script-src')).toBe("script-src 'self' https://gc.zgo.at")
    expect(part(policy, 'connect-src')).toBe("connect-src 'self' https://my-code.goatcounter.com")
    expect(part(policy, 'img-src')).toContain('https://my-code.goatcounter.com')
    expect(part(policy, 'default-src')).toBe("default-src 'self'")
  })
})
