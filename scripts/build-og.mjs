/**
 * 링크를 공유할 때 나오는 이미지(public/og-ko-2.png, og-en-2.png, og-ja-2.png, 1200 × 630)를 만든다.
 *
 *   node scripts/build-og.mjs [크롬 실행 파일] [언어 ...]
 *
 * 샘플 그림과 글꼴은 화면에서 쓰는 파일을 그대로 쓴다. 글꼴에는 화면 문구의 글자만 들어 있으므로
 * 여기 문구도 화면에 있는 글자로만 쓴다. 공유 이미지는 움직이지 않으므로 떨린 선을 세 겹으로 겹쳐 보여 준다.
 * 2:1로 잘리는 곳이 있어 위아래 15px에는 글자를 두지 않는다.
 * 내용을 바꾸면 파일 이름의 숫자도 올린다 (SNS는 주소가 같으면 예전 이미지를 계속 쓴다).
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const chrome = process.argv[2] ?? process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const path = (p) => fileURLToPath(new URL('../' + p, import.meta.url))
const data = (p, type) => `data:${type};base64,${readFileSync(path(p)).toString('base64')}`

/** 파일 이름에 붙는 숫자 */
const VERSION = 2
/** 이름 아래의 두 줄과 금색 한 줄 */
const TEXT = {
  ko: ['그림 한 장을 넣으면', '선이 떨리는 GIF와 MP4로 만들어요.', '로그인 없이 브라우저 안에서'],
  en: ['Turn one drawing into', 'a line boil GIF or MP4.', 'No sign-in, all in your browser'],
  ja: ['1枚の絵を追加すると、', '線がゆれるGIFやMP4になります。', 'ログイン不要、ブラウザの中だけ'],
}
const langs = process.argv.length > 3 ? process.argv.slice(3) : Object.keys(TEXT)
const vase = data('src/assets/samples/vase.svg', 'image/svg+xml')
const font = (w, lang) =>
  `@font-face{font-family:F;font-weight:${w};src:url(${data(`src/assets/fonts/line-boil-sans-${lang === 'ja' ? 'jp-' : ''}${w}.woff2`, 'font/woff2')})}`

function page(lang) {
  const [line1, line2, note] = TEXT[lang]
  // 겹마다 다른 무늬로 비튼다. 아래 겹만 온전히 칠하고 위의 두 겹은 선이 비치게 곱한다
  const layers = [
    [1, 1, 'normal'],
    [2, 0.55, 'multiply'],
    [3, 0.4, 'multiply'],
  ]
  return `<!doctype html><meta charset="utf-8"><style>
${font(400, lang)}${font(600, lang)}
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
<text x="80" y="190" font-size="104" font-weight="600">Line Boil</text><text x="80" y="300" font-size="104" font-weight="600">Studio</text>
<text x="84" y="400" font-size="36">${line1}</text><text x="84" y="452" font-size="36">${line2}</text>
<text x="84" y="545" font-size="30" font-weight="600" style="fill:#FFD76A">${note}</text></svg>`
}

const tmp = mkdtempSync(join(tmpdir(), 'line-boil-og-'))
try {
  for (const lang of langs) {
    const html = join(tmp, `${lang}.html`)
    const name = `og-${lang}-${VERSION}.png`
    const out = path(`public/${name}`)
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
    console.log(name, Math.round(png.length / 1024) + 'KB')
  }
} finally {
  rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
