/**
 * 사이트와 함께 배포하는 코드와 글꼴의 라이선스를 public/licenses.txt로 모은다.
 * 라이선스 페이지에 보여 줄 이름, 버전, 라이선스 목록(src/assets/licenses.json)도 함께 만든다.
 *
 *   npm run licenses
 *
 * 의존성을 더하거나 버전을 올리면 다시 실행한다. 빌드할 때 vite.config.ts가 빠진 것이 없는지 확인한다.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const read = (path) => readFileSync(new URL(path, root), 'utf8').replace(/\r\n/g, '\n').trim()

/** pako의 LICENSE에는 MIT만 있지만 압축 코드(src/zlib)는 Zlib 라이선스다 */
const ZLIB = `The files in src/zlib are under the zlib License:

(C) 1995-2013 Jean-loup Gailly and Mark Adler
(C) 2014-2017 Vitaly Puzrin and Andrey Tupitsin

This software is provided 'as-is', without any express or implied
warranty. In no event will the authors be held liable for any damages
arising from the use of this software.

Permission is granted to anyone to use this software for any purpose,
including commercial applications, and to alter it and redistribute it
freely, subject to the following restrictions:

1. The origin of this software must not be misrepresented; you must not
   claim that you wrote the original software. If you use this software
   in a product, an acknowledgment in the product documentation would be
   appreciated but is not required.
2. Altered source versions must be plainly marked as such, and must not be
   misrepresented as being the original software.
3. This notice may not be removed or altered from any source distribution.`

const PACKAGES = {
  react: {},
  'react-dom': {},
  scheduler: {},
  gifenc: {},
  fflate: {},
  pako: { after: ZLIB },
  mediabunny: {
    before: (v) => `Source code: https://github.com/Vanilagy/mediabunny
This version: https://registry.npmjs.org/mediabunny/-/mediabunny-${v}.tgz
Used without modification.`,
  },
  // 기본 스타일(preflight)이 CSS에 들어간다
  tailwindcss: {},
  // 코드를 나눠 불러오는 짧은 도우미가 들어간다. 뒤쪽은 Vite 자신이 묶은 도구들이라 배포하지 않는다
  vite: { cut: '# Licenses of bundled dependencies' },
}

/** 라이선스 페이지의 표 */
const list = []

const sections = Object.entries(PACKAGES).map(([name, { before, after, cut }]) => {
  const dir = `node_modules/${name}/`
  const { version, license } = JSON.parse(read(dir + 'package.json'))
  const file = readdirSync(new URL(dir, root)).find((f) => /^licen[sc]e(\.md|\.txt)?$/i.test(f))
  if (!file) throw new Error(`${name}: 라이선스 파일을 찾지 못했습니다.`)
  let text = read(dir + file)
  if (cut) {
    if (!text.includes(cut)) throw new Error(`${name}: 라이선스 파일의 구성이 바뀌었습니다.`)
    text = text.slice(0, text.indexOf(cut)).trim()
  }
  // SPDX 식의 괄호와 AND는 읽기 쉽게 푼다: (MIT AND Zlib) → MIT, Zlib
  list.push({ name, version, license: license.replace(/[()]/g, '').replace(/ AND /g, ', ') })
  return [`${name} ${version} (${license})`, before?.(version), text, after].filter(Boolean).join('\n\n')
})

const out = [
  `Line Boil Studio
https://github.com/hanataba227/line-boil-studio

${read('LICENSE')}`,
  `This site includes the following software and fonts.`,
  ...sections,
  `Fonts

"Line Boil Sans" is a subset of IBM Plex Sans KR.
"Line Boil Sans JP" is a subset of IBM Plex Sans JP.

${read('public/fonts/OFL.txt')}`,
].join(`\n\n${'='.repeat(72)}\n\n`)

writeFileSync(new URL('public/licenses.txt', root), out + '\n')
writeFileSync(new URL('src/assets/licenses.json', root), JSON.stringify(list, null, 2) + '\n')
console.log(`public/licenses.txt ${Math.round(out.length / 1024)}KB, ${sections.length}개`)
