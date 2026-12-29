import type { Lang } from './i18n'
import type { LinkKey } from './i18n/pages'

export const GITHUB = 'https://github.com/hanataba227/line-boil-studio'

/** 사이트 안팎의 주소. 한국어 페이지는 맨 위에, 영어 페이지는 en/ 아래에 같은 이름으로 있다 */
export function siteLinks(lang: Lang, base: string = import.meta.env.BASE_URL): Record<LinkKey, string> {
  const root = base + (lang === 'en' ? 'en/' : '')
  return {
    home: root,
    guide: `${root}#guide`,
    faq: `${root}#faq`,
    privacy: `${root}privacy/`,
    licenses: `${root}licenses/`,
    sitemap: `${root}sitemap/`,
    licensesTxt: `${base}licenses.txt`,
    otherLang: base + (lang === 'en' ? '' : 'en/'),
    github: GITHUB,
    issues: `${GITHUB}/issues`,
    githubPrivacy: 'https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement',
    goatcounterPrivacy: 'https://www.goatcounter.com/help/privacy',
  }
}

/** 다른 사이트로 나가는 주소인가 */
export const external = (href: string) => /^https?:/.test(href)
