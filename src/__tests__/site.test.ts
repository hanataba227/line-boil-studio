/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'

/** 검색 결과·공유 링크·설치 이름과 저장소 문서 */

const read = (path: string) => readFileSync(path, 'utf8')
const page = (path: string) => new DOMParser().parseFromString(read(path), 'text/html')
const meta = (doc: Document, key: string) =>
  doc.querySelector(`meta[name="${key}"], meta[property="${key}"]`)?.getAttribute('content') ?? ''

const PAGES = [
  { lang: 'ko', html: 'index.html', manifest: 'public/manifest.webmanifest', name: '라인 보일 스튜디오', short: '라인 보일' },
  { lang: 'en', html: 'en/index.html', manifest: 'public/en/manifest.webmanifest', name: 'Line Boil Studio', short: 'Line Boil' },
]

describe.each(PAGES)('$lang 페이지의 이름과 문구', ({ lang, html, manifest, name, short }) => {
  const doc = page(html)
  const data = JSON.parse(doc.querySelector('script[type="application/ld+json"]')!.textContent!)
  const app = JSON.parse(read(manifest))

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
    const file = `og-${lang}.png`
    for (const key of ['og:image', 'twitter:image']) expect(meta(doc, key).endsWith(`/line-boil-studio/${file}`)).toBe(true)
    const png = readFileSync(`public/${file}`)
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
    expect([meta(doc, 'og:image:width'), meta(doc, 'og:image:height')]).toEqual(['1200', '630'])
    expect(png.length).toBeLessThan(5_000_000)
    expect(meta(doc, 'og:image:alt')).toContain(lang === 'ko' ? '화병' : 'vase')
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
    for (const text of ['Jean-loup Gailly', 'Mozilla Public License', 'github.com/Vanilagy/mediabunny', 'IBM Corp.', 'YoonDesign'])
      expect(notices).toContain(text)
    expect(notices.replace(/\r/g, '')).toContain(read('LICENSE').replace(/\r/g, '').trim())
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
