/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { brotliDecompressSync } from 'node:zlib'
import { describe, it, expect } from 'vitest'
import { ko } from '../i18n/ko'
import { en } from '../i18n/en'
import { guideEn, guideKo } from '../i18n/guide'
import { pagesEn, pagesKo } from '../i18n/pages'

/**
 * 화면의 모든 글자가 추린 글꼴에 있는지 확인한다.
 * 실패하면 scripts/build-fonts.py를 다시 실행한다.
 */

/** WOFF2에서 cmap 표를 꺼내 들어 있는 글자를 모은다 (cmap은 변환되지 않고 그대로 들어 있다) */
function charsIn(path: string): Set<number> {
  const file = readFileSync(path)
  const tables = file.readUInt16BE(12)
  let at = 48
  const uint = () => {
    let v = 0
    for (;;) {
      const b = file[at++]
      v = v * 128 + (b & 127)
      if (!(b & 128)) return v
    }
  }
  let offset = 0
  let cmapAt = -1
  for (let i = 0; i < tables; i++) {
    const flags = file[at++]
    const tag = flags & 63
    if (tag === 63) at += 4
    const version = flags >> 6
    const length = uint()
    // glyf(10)·loca(11)는 0번이, 나머지는 0번이 아닌 것이 변환된 표다
    const stored = (tag === 10 || tag === 11 ? version === 0 : version !== 0) ? uint() : length
    if (tag === 0) cmapAt = offset
    offset += stored
  }
  const data = brotliDecompressSync(file.subarray(at, at + file.readUInt32BE(20)))
  const cmap = data.subarray(cmapAt)
  const found = new Set<number>()
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const sub = cmap.subarray(cmap.readUInt32BE(4 + i * 8 + 4))
    if (sub.readUInt16BE(0) === 12) {
      for (let g = 0; g < sub.readUInt32BE(12); g++)
        for (let c = sub.readUInt32BE(16 + g * 12); c <= sub.readUInt32BE(20 + g * 12); c++) found.add(c)
    } else if (sub.readUInt16BE(0) === 4) {
      const n = sub.readUInt16BE(6) / 2
      for (let s = 0; s < n; s++)
        for (let c = sub.readUInt16BE(16 + n * 2 + s * 2); c <= sub.readUInt16BE(14 + s * 2) && c < 0xffff; c++) found.add(c)
    }
  }
  return found
}

/** 사전의 모든 문구. 함수 문구는 소스에 적힌 글자를 쓴다 */
function texts(o: unknown): string {
  if (typeof o === 'function') return o.toString()
  if (o && typeof o === 'object') return Object.values(o).map(texts).join('')
  return String(o)
}

const sources = import.meta.glob(['../**/*.tsx', '!../**/__tests__/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

const used = [...new Set(texts([ko, en, guideKo, guideEn, pagesKo, pagesEn]))].filter((c) => c.codePointAt(0)! >= 32)

describe('글꼴', () => {
  for (const weight of [400, 600]) {
    it(`문구의 모든 글자가 굵기 ${weight} 글꼴에 있다`, () => {
      const font = charsIn(`src/assets/fonts/line-boil-sans-${weight}.woff2`)
      expect(font.size).toBeGreaterThan(300)
      expect(font.has('떨'.codePointAt(0)!)).toBe(true)
      expect(font.has('뷁'.codePointAt(0)!)).toBe(false)
      expect(used.filter((c) => !font.has(c.codePointAt(0)!))).toEqual([])
    })
  }

  it('화면 문구는 모두 사전에 있다 (부품에 직접 적은 글자 없음)', () => {
    const hits = Object.entries(sources).flatMap(([file, text]) => {
      const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$|\s\/\/ .*$/gm, '')
      const found = code.match(/[^ -~\s]+/g)
      return found ? [`${file}: ${found.join(' ')}`] : []
    })
    expect(hits).toEqual([])
  })
})
