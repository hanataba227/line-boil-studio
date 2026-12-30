import { langDir, type Lang } from './langs'
import type { LinkKey } from './i18n/pages'

export const GITHUB = 'https://github.com/hanataba227/line-boil-studio'

/** 카카오 이모티콘 파일을 만드는 공식 도구 */
export const KAKAO_ANIMATOR = 'https://emoticonstudio.kakao.com/webp-animator'

/** 사이트 안팎의 주소. 한국어 페이지는 맨 위에, 다른 언어는 en/, jp/ 아래에 같은 이름으로 있다 */
export function siteLinks(lang: Lang, base: string = import.meta.env.BASE_URL): Record<LinkKey, string> {
  const root = base + langDir(lang)
  return {
    home: root,
    guide: `${root}#guide`,
    faq: `${root}#faq`,
    privacy: `${root}privacy/`,
    licenses: `${root}licenses/`,
    sitemap: `${root}sitemap/`,
    licensesTxt: `${base}licenses.txt`,
    github: GITHUB,
    issues: `${GITHUB}/issues`,
    githubPrivacy: 'https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement',
    goatcounterPrivacy: 'https://www.goatcounter.com/help/privacy',
  }
}

/** 다른 사이트로 나가는 주소인가 */
export const external = (href: string) => /^https?:/.test(href)
