/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'

/**
 * 디자인 토큰 규칙 검사
 * 컴포넌트는 hex 색·임의 글자 크기·Tailwind 기본 팔레트 대신 역할 토큰(bg-brand, text-ink-muted …)을 쓴다.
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
]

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
})
