/**
 * 링크를 공유할 때 나오는 이미지(public/og-ko.png, og-en.png · 1200 × 630)를 만든다.
 *
 *   node scripts/build-og.mjs [크롬 실행 파일]
 *
 * 붓글씨, 샘플 그림, 글꼴은 화면에서 쓰는 파일을 그대로 쓴다. 공유 이미지는 움직이지 않으므로
 * 떨린 선을 세 겹으로 겹쳐 보여 준다. 2:1로 잘리는 곳이 있어 위아래 15px에는 글자를 두지 않는다.
 * 내용을 바꾸면 파일 이름도 바꾼다 (SNS는 주소가 같으면 예전 이미지를 계속 쓴다).
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const chrome = process.argv[2] ?? process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const path = (p) => fileURLToPath(new URL('../' + p, import.meta.url))
const data = (p, type) => `data:${type};base64,${readFileSync(path(p)).toString('base64')}`

const TEXT = {
  ko: ['그림 한 장을 넣으면', '선이 살아 움직여요.', '라인 보일 스튜디오'],
  en: ['Drop in a drawing and', 'its lines come alive.', 'Line Boil Studio'],
}
const words = readFileSync(path('src/assets/words.ts'), 'utf8')
const vase = data('src/assets/samples/vase.svg', 'image/svg+xml')
const font = (w) =>
  `@font-face{font-family:F;font-weight:${w};src:url(${data(`src/assets/fonts/line-boil-sans-${w}.woff2`, 'font/woff2')})}`

function page(lang) {
  const [, h, d] = words.match(new RegExp(`${lang}: \\{ w: \\d+, h: (\\d+), d: '([^']+)'`))
  const [line1, line2, name] = TEXT[lang]
  // 겹마다 다른 무늬로 비튼다. 아래 겹만 온전히 칠하고 위의 두 겹은 선이 비치게 곱한다
  const layers = [
    [1, 1, 'normal'],
    [2, 0.55, 'multiply'],
    [3, 0.4, 'multiply'],
  ]
  return `<!doctype html><meta charset="utf-8"><style>
${font(400)}${font(600)}
*{margin:0}body{background:#5C6577;overflow:hidden}svg{display:block}text{font-family:F;fill:#F4EFE3}
</style><svg width="1200" height="630" viewBox="0 0 1200 630"><defs>
${layers
  .map(
    ([n]) => `<filter id="w${n}" x="0" y="0" width="1" height="1">
<feTurbulence type="fractalNoise" baseFrequency=".022" numOctaves="1" seed="${n * 7}"/>
<feDisplacementMap in="SourceGraphic" scale="26" xChannelSelector="R" yChannelSelector="G"/></filter>`,
  )
  .join('')}
<radialGradient id="glow"><stop stop-color="#77819A"/><stop offset="1" stop-color="#77819A" stop-opacity="0"/></radialGradient>
<clipPath id="paper"><rect x="738" y="63" width="400" height="504" rx="6"/></clipPath></defs>
<ellipse cx="938" cy="315" rx="420" ry="390" fill="url(#glow)"/>
<g clip-path="url(#paper)" style="isolation:isolate"><rect x="738" y="63" width="400" height="504" fill="#F4EFE3"/>
${layers
  .map(
    ([n, opacity, blend]) =>
      `<image href="${vase}" x="730" y="55" width="416" height="520" filter="url(#w${n})" opacity="${opacity}" style="mix-blend-mode:${blend}"/>`,
  )
  .join('')}</g>
<path transform="translate(70 92) scale(${230 / h})" d="${d}" fill="#F4EFE3"/>
<text x="84" y="395" font-size="44">${line1}</text><text x="84" y="455" font-size="44">${line2}</text>
<text x="84" y="545" font-size="30" font-weight="600" style="fill:#FFD76A">${name}</text></svg>`
}

const tmp = mkdtempSync(join(tmpdir(), 'line-boil-og-'))
try {
  for (const lang of ['ko', 'en']) {
    const html = join(tmp, `${lang}.html`)
    const out = path(`public/og-${lang}.png`)
    writeFileSync(html, page(lang))
    execFileSync(
      chrome,
      [
        '--headless',
        `--user-data-dir=${join(tmp, 'profile')}`,
        '--hide-scrollbars',
        '--force-device-scale-factor=1',
        '--window-size=1200,630',
        '--virtual-time-budget=3000',
        `--screenshot=${out}`,
        pathToFileURL(html).href,
      ],
      { stdio: 'ignore' },
    )
    const png = readFileSync(out)
    const size = `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`
    if (size !== '1200x630') throw new Error(`크기가 다릅니다: ${size}`)
    console.log(`og-${lang}.png`, Math.round(png.length / 1024) + 'KB')
  }
} finally {
  rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
