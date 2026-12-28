/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'

/**
 * 디자인 토큰 규칙 검사
 * 컴포넌트는 hex 색·임의 글자 크기·Tailwind 기본 팔레트 대신 역할 토큰(bg-surface, text-ink …)을 쓴다.
 * 색 값은 src/index.css의 CSS 변수에만 있고, tailwind.config.js는 그 변수를 참조한다.
 */

const sources = import.meta.glob(['../**/*.tsx', '!../**/__tests__/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

// CSS는 ?raw로 불러오면 Vitest가 비워 버리므로 파일을 직접 읽는다 (테스트는 저장소 루트에서 실행)
const css = readFileSync('src/index.css', 'utf8')
const tailwindConfig = readFileSync('tailwind.config.js', 'utf8')

const RULES: { name: string; pattern: RegExp }[] = [
  { name: 'hex 색', pattern: /#[0-9a-fA-F]{3,8}\b/g },
  { name: '임의 글자 크기', pattern: /\btext-\[\d+(\.\d+)?px\]/g },
  {
    name: 'Tailwind 기본 팔레트 색',
    pattern:
      /\b(bg|text|border|ring|accent|stroke|fill|from|to|divide|outline|placeholder)-(gray|slate|zinc|neutral|stone|purple|violet|indigo|amber|yellow|red|rose|green|emerald|blue|sky)-\d{2,3}\b/g,
  },
  { name: '검은색·흰색', pattern: /\b(bg|text|border|ring|fill|stroke|outline|accent)-(white|black)\b/g },
  { name: '14px보다 작은 글자', pattern: /\btext-(xs|\[0?\.\d+rem\])/g },
  {
    name: '예전 색 이름',
    pattern: /\b(brand|ink-(muted|secondary)|surface-(sunken|strong|raised)|danger-subtle|overlay)\b/g,
  },
]

/** index.css의 토큰 값 */
const rgb = (name: string) => {
  const m = css.match(new RegExp(`--${name}:\\s*(\\d+) (\\d+) (\\d+);`))
  if (!m) throw new Error(`토큰 없음: ${name}`)
  return m.slice(1, 4).map(Number)
}
const luminance = (c: number[]) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(rgb(a)), luminance(rgb(b))].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe('디자인 토큰', () => {
  it('검사할 컴포넌트 파일을 찾는다', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(5)
  })

  for (const { name, pattern } of RULES) {
    it(`컴포넌트에 ${name}을 직접 쓰지 않는다`, () => {
      const hits = Object.entries(sources).flatMap(([file, text]) =>
        text.split('\n').flatMap((line, i) => {
          const found = line.match(pattern)
          return found ? [`${file}:${i + 1} ${found.join(', ')}`] : []
        }),
      )
      expect(hits).toEqual([])
    })
  }

  it('tailwind.config.js의 모든 토큰이 index.css에 정의돼 있다', () => {
    const used = [...tailwindConfig.matchAll(/token\('([\w-]+)'\)/g)].map((m) => m[1])
    expect(used.length).toBeGreaterThan(10)
    const missing = used.filter((t) => !new RegExp(`--${t}:\\s*\\d+ \\d+ \\d+;`).test(css))
    expect(missing).toEqual([])
  })

  // [위에 놓이는 색, 바탕, 필요한 대비]
  it.each([
    ['ink-body', 'bg', 4.5],
    ['ink-body', 'surface', 4.5],
    ['ink', 'bg', 4.5],
    ['ink', 'surface', 4.5],
    ['ink', 'deep', 4.5],
    ['deep', 'ink', 4.5],
    ['deep', 'primary', 4.5],
    ['deep', 'primary-hover', 4.5],
    ['danger', 'bg', 4.5],
    ['line-strong', 'bg', 3],
    ['primary', 'surface', 3],
    ['focus', 'bg', 3],
  ] as const)('%s / %s 대비가 %s 이상이다', (fg, bg, min) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(min)
  })
})
