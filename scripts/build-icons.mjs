/**
 * 탭 아이콘(public/favicon.svg)으로 홈 화면 아이콘(public/icons/*.png)을 만든다.
 *
 *   node scripts/build-icons.mjs [크롬 실행 파일]
 *
 * favicon.svg의 모양을 바꾼 뒤에 돌린다. 바탕 사각형 다음에 오는 내용을 그림으로 쓴다.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const chrome = process.argv[2] ?? process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const path = (p) => fileURLToPath(new URL('../' + p, import.meta.url))

const source = readFileSync(path('public/favicon.svg'), 'utf8')
const rect = /<rect[^>]*fill="(#[0-9A-Fa-f]{6})"[^>]*\/>/.exec(source)
if (!rect) throw new Error('favicon.svg에 바탕 사각형이 없습니다')
const bg = rect[1]
const mark = source.slice(rect.index + rect[0].length, source.lastIndexOf('</svg>'))

/**
 * [파일, 크기, 모서리 반지름(32 기준), 그림 배율]
 * 둥근 아이콘은 모서리가 투명하다. 애플 아이콘과 마스크용은 기기가 모서리를 깎으므로 바탕을 꽉 채운다.
 * 마스크용은 가운데 80%만 보일 수 있어 그림을 줄인다.
 */
const ICONS = [
  ['icon-192.png', 192, 7, 1],
  ['icon-512.png', 512, 7, 1],
  ['apple-touch-icon.png', 180, 0, 0.9],
  ['maskable-512.png', 512, 0, 0.68],
]

const page = (size, radius, scale) => `<!doctype html><meta charset="utf-8">
<style>*{margin:0}html,body{background:transparent;overflow:hidden}svg{display:block}</style>
<svg width="${size}" height="${size}" viewBox="0 0 32 32"><rect width="32" height="32" rx="${radius}" fill="${bg}"/>
<g transform="translate(16 16) scale(${scale}) translate(-16 -16)">${mark}</g></svg>`

const tmp = mkdtempSync(join(tmpdir(), 'line-boil-icons-'))
try {
  for (const [name, size, radius, scale] of ICONS) {
    const html = join(tmp, name + '.html')
    const out = path('public/icons/' + name)
    writeFileSync(html, page(size, radius, scale))
    execFileSync(
      chrome,
      [
        '--headless',
        `--user-data-dir=${join(tmp, 'profile')}`,
        '--hide-scrollbars',
        '--force-device-scale-factor=1',
        '--default-background-color=00000000',
        `--window-size=${size},${size}`,
        `--screenshot=${out}`,
        pathToFileURL(html).href,
      ],
      { stdio: 'ignore' },
    )
    const png = readFileSync(out)
    const got = `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`
    if (got !== `${size}x${size}`) throw new Error(`${name}: 크기가 다릅니다 (${got})`)
    console.log(name, got, Math.round(png.length / 1024) + 'KB')
  }
} finally {
  rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
