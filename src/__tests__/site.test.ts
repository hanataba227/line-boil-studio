/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'
import { ko } from '../i18n/ko'
import { en } from '../i18n/en'
import { ja } from '../i18n/ja'
import { LANGS, langDir } from '../langs'
import { siteLinks } from '../links'

/** 검색 결과·공유 링크·설치 이름과 저장소 문서 */

const read = (path: string) => readFileSync(path, 'utf8')
const page = (path: string) => new DOMParser().parseFromString(read(path), 'text/html')
const meta = (doc: Document, key: string) =>
  doc.querySelector(`meta[name="${key}"], meta[property="${key}"]`)?.getAttribute('content') ?? ''

const SITE = 'https://hanataba227.github.io/line-boil-studio/'
const NAME = 'Line Boil Studio'
const VASE = { ko: '화병', en: 'vase', ja: '花びん' }
const PAGES = LANGS.map(({ id }) => ({
  lang: id,
  html: `${langDir(id)}index.html`,
  manifest: `public/${langDir(id)}manifest.webmanifest`,
}))
/** 모든 언어의 같은 페이지를 서로 가리키는가. 기본은 한국어다 */
const alternates = (doc: Document) =>
  Object.fromEntries([...doc.querySelectorAll('link[hreflang]')].map((l) => [l.getAttribute('hreflang'), l.getAttribute('href')]))
const expected = (path: string) => ({
  ...Object.fromEntries(LANGS.map(({ id }) => [id, SITE + langDir(id) + path])),
  'x-default': SITE + path,
})

describe.each(PAGES)('$lang 페이지의 이름과 문구', ({ lang, html, manifest }) => {
  const name = NAME
  const short = 'Line Boil'
  const doc = page(html)
  const data = JSON.parse(doc.querySelector('script[type="application/ld+json"]')!.textContent!)
  const app = JSON.parse(read(manifest))

  it('언어와 주소가 맞고, 다른 언어의 페이지를 가리킨다', () => {
    const url = SITE + langDir(lang)
    expect(doc.documentElement.lang).toBe(lang)
    expect(data).toMatchObject({ url, inLanguage: lang })
    expect(meta(doc, 'og:url')).toBe(url)
    expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(url)
    expect(doc.querySelector('link[rel="manifest"]')?.getAttribute('href')).toBe(`/line-boil-studio/${langDir(lang)}manifest.webmanifest`)
    expect(alternates(doc)).toEqual(expected(''))
  })

  it('어디에서나 같은 이름을 쓴다', () => {
    expect(doc.title.startsWith(name)).toBe(true)
    for (const key of ['og:title', 'og:site_name', 'twitter:title']) expect(meta(doc, key)).toBe(name)
    expect(data.name).toBe(name)
    expect(app).toMatchObject({ name, short_name: short, lang })
  })

  it('설명이 같고, 화면에서 쓰지 않는 옛말이 없다', () => {
    expect(data.description).toBe(meta(doc, 'description'))
    expect(app.description).toBe(meta(doc, 'description'))
    expect(meta(doc, 'twitter:description')).toBe(meta(doc, 'og:description'))
    expect(read(html) + read(manifest)).not.toMatch(/업로드|서버리스|위글위글|upload/i)
  })

  it('공유 이미지가 실제로 있고 크기가 맞는다', () => {
    const file = `og-${lang}-2.png`
    for (const key of ['og:image', 'twitter:image']) expect(meta(doc, key).endsWith(`/line-boil-studio/${file}`)).toBe(true)
    const png = readFileSync(`public/${file}`)
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
    expect([meta(doc, 'og:image:width'), meta(doc, 'og:image:height')]).toEqual(['1200', '630'])
    expect(png.length).toBeLessThan(5_000_000)
    expect(meta(doc, 'og:image:alt')).toContain(VASE[lang])
  })
})

describe('라이선스', () => {
  const notices = read('public/licenses.txt')

  it('함께 배포하는 것이 모두 들어 있다 (빠진 것이 있으면 npm run licenses)', () => {
    // 간접 의존성과 CSS만 쓰는 패키지도 적는다. 코드에 들어간 나머지는 빌드할 때 확인한다
    const { dependencies } = JSON.parse(read('package.json'))
    for (const name of [...Object.keys(dependencies), 'scheduler', 'tailwindcss', 'vite']) {
      const { version } = JSON.parse(read(`node_modules/${name}/package.json`))
      expect(notices, name).toContain(`\n${name} ${version} (`)
    }
    for (const text of ['Jean-loup Gailly', 'Mozilla Public License', 'github.com/Vanilagy/mediabunny', 'IBM Corp.'])
      expect(notices).toContain(text)
    expect(notices.replace(/\r/g, '')).toContain(read('LICENSE').replace(/\r/g, '').trim())
  })

  it('라이선스 페이지의 표가 전문과 같은 버전을 쓴다', () => {
    const list: { name: string; version: string; license: string }[] = JSON.parse(read('src/assets/licenses.json'))
    expect(list.length).toBeGreaterThan(5)
    for (const { name, version, license } of list) {
      expect(notices, name).toContain(`\n${name} ${version} (`)
      expect(license).not.toMatch(/[()]/)
    }
  })
})

describe('한국어 이름은 검색에서만 쓴다', () => {
  const doc = page('index.html')
  const data = JSON.parse(doc.querySelector('script[type="application/ld+json"]')!.textContent!)

  it('제목, 설명, 구조화 데이터에 한국어 이름과 검색어가 있다', () => {
    expect(doc.title).toContain('(라인 보일 스튜디오)')
    expect(data.alternateName).toContain('라인 보일 스튜디오')
    expect(meta(doc, 'description')).toContain('라인 보일')
  })

  it('화면에 보이는 이름은 영어다', () => {
    expect(ko.header.name).toBe(NAME)
    expect(en.header.name).toBe(NAME)
    expect(ja.header.name).toBe(NAME)
  })
})

describe('안내 페이지', () => {
  const INFO = ['privacy', 'licenses', 'sitemap']
  const files = INFO.flatMap((id) => [
    { id, lang: 'ko', html: `${id}/index.html`, url: `${SITE}${id}/` },
    { id, lang: 'en', html: `en/${id}/index.html`, url: `${SITE}en/${id}/` },
    { id, lang: 'ja', html: `jp/${id}/index.html`, url: `${SITE}jp/${id}/` },
  ])

  it.each(files)('$html: 언어, 종류, 주소, 이름이 맞다', ({ id, lang, html, url }) => {
    const doc = page(html)
    expect(doc.documentElement.lang).toBe(lang)
    expect(doc.documentElement.dataset.page).toBe(id)
    expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(url)
    expect(alternates(doc)).toEqual(expected(`${id}/`))
    expect(doc.title.endsWith(`| ${NAME}`)).toBe(true)
    expect(meta(doc, 'description')).not.toBe('')
    expect(doc.querySelector('script[src="/src/page.tsx"]')).not.toBeNull()
  })

  it('없는 주소의 페이지는 검색에 나오지 않는다', () => {
    const doc = page('404.html')
    expect(doc.documentElement.dataset.page).toBe('not-found')
    expect(meta(doc, 'robots')).toBe('noindex')
  })

  it('sitemap.xml과 빌드 설정에 모든 페이지가 있다', () => {
    const xml = read('public/sitemap.xml')
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
    expect(locs).toEqual([SITE, `${SITE}en/`, `${SITE}jp/`, ...files.map((f) => f.url)])
    const config = read('vite.config.ts')
    for (const id of INFO) expect(config).toContain(`'${id}'`)
    expect(config).toContain('./404.html')
  })

  it('화면의 링크가 실제 페이지를 가리킨다', () => {
    for (const { id: lang } of LANGS) {
      const to = siteLinks(lang, '/')
      for (const id of INFO) expect(existsSync(`.${to[id as 'privacy']}index.html`), to[id as 'privacy']).toBe(true)
      expect(existsSync(`public${to.licensesTxt}`)).toBe(true)
    }
  })
})

describe('README', () => {
  it.each(['README.md', 'README.en.md'])('%s의 그림과 저장소 안 링크가 실제로 있다', (file) => {
    const text = read(file)
    const links = [...text.matchAll(/src="([^"]+)"|\]\(([^)#]+)\)/g)].map((m) => m[1] ?? m[2])
    const local = links.filter((l) => !/^https?:/.test(l))
    expect(local.length).toBeGreaterThan(3)
    for (const l of local) expect(existsSync(l), l).toBe(true)
  })
})
