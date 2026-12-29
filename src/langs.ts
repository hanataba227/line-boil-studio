/**
 * 화면 언어 목록. 언어를 더하면 여기, 사전(i18n/), HTML 엔트리와 vite.config.ts, sitemap.xml에 함께 넣는다.
 * 이름은 다른 언어의 화면에도 나오므로 사전에 두지 않는다 (추린 글꼴에 없는 글자는 기기 글꼴로 나온다).
 */
export const LANGS = [
  { id: 'ko', dir: '', name: '한국어', title: '한국어로 보기' },
  { id: 'en', dir: 'en/', name: 'English', title: 'View in English' },
  { id: 'ja', dir: 'jp/', name: '日本語', title: '日本語で見る' },
] as const

export type Lang = (typeof LANGS)[number]['id']

/** 언어별 폴더. 한국어는 맨 위에 있다. 일본어는 언어 코드(ja)와 주소(jp/)가 다르다 */
export const langDir = (lang: Lang) => LANGS.find((l) => l.id === lang)!.dir

/** 첫 화면에서 다른 언어의 첫 화면으로 가는 상대 주소 */
export const langHome = (from: Lang, to: Lang) => (from === 'ko' ? './' : '../') + langDir(to)
