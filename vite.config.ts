import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { contentSecurityPolicy } from './src/csp'

const BASE = '/line-boil-studio/'
const entry = (p: string) => fileURLToPath(new URL(p, import.meta.url))

/** public 폴더에서 함께 미리 캐시할 파일 (화면에서 쓰지 않는 공유 이미지는 제외) */
const PUBLIC_PRECACHE = [
  'favicon.svg',
  'manifest.webmanifest',
  'en/manifest.webmanifest',
  'jp/manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'licenses.txt',
]

/**
 * C9: 빌드 결과 목록으로 서비스 워커(dist/sw.js)를 만든다.
 * 내용이 바뀌면 VERSION이 바뀌어 새 캐시로 교체된다.
 */
function serviceWorker(): Plugin {
  return {
    name: 'line-boil-sw',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const files = Object.keys(bundle)
        .filter((f) => !f.endsWith('.map'))
        .sort()
      const hash = createHash('sha256')
      for (const f of files) {
        const item = bundle[f]
        hash.update(f)
        hash.update(item.type === 'chunk' ? item.code : item.source)
      }
      // 이 파일들은 이름에 해시가 없어서, 내용이 바뀌면 버전도 바꿔야 예전 방문자가 새로 받는다
      for (const f of PUBLIC_PRECACHE) hash.update(f).update(readFileSync(entry(`./public/${f}`)))
      // 일본어 글꼴은 일본어 화면에서만 쓰므로 미리 받지 않는다. 그 화면을 다시 열 때 저장된다
      const precache = [...files.filter((f) => !f.includes('line-boil-sans-jp')), ...PUBLIC_PRECACHE]
      const source = readFileSync(entry('./scripts/sw-template.js'), 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__BASE__', BASE)
        .replace('__PRECACHE__', JSON.stringify(precache, null, 2))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

/** 보안 정책을 HTML 맨 앞에 넣는다. 개발 서버는 인라인 스크립트를 쓰므로 빌드에만 */
function securityPolicy(goatcounterCode?: string): Plugin {
  return {
    name: 'line-boil-csp',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: contentSecurityPolicy(goatcounterCode) },
        injectTo: 'head-prepend',
      },
    ],
  }
}

/** 배포하는 코드에 들어간 패키지가 모두 public/licenses.txt에 있는지 확인한다 */
function licenseCheck(): Plugin {
  return {
    name: 'line-boil-licenses',
    apply: 'build',
    generateBundle(_, bundle) {
      const notices = readFileSync(entry('./public/licenses.txt'), 'utf8')
      const names = new Set<string>()
      for (const item of Object.values(bundle)) {
        if (item.type !== 'chunk') continue
        for (const id of Object.keys(item.modules)) {
          const name = id.replace(/\\/g, '/').match(/.*\/node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1]
          if (name) names.add(name)
        }
      }
      for (const name of names) {
        const { version } = JSON.parse(readFileSync(entry(`./node_modules/${name}/package.json`), 'utf8'))
        if (!notices.includes(`\n${name} ${version} (`))
          this.error(`${name} ${version}의 라이선스가 public/licenses.txt에 없습니다. npm run licenses를 실행하세요.`)
      }
    },
  }
}

export default defineConfig(({ mode }) => ({
  base: BASE,
  plugins: [
    react(),
    securityPolicy(loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), 'VITE_').VITE_GOATCOUNTER_CODE),
    licenseCheck(),
    serviceWorker(),
  ],
  // Worker 안에서 MP4 인코더(mediabunny)를 필요할 때만 불러오려면 ES 모듈 Worker여야 한다
  worker: { format: 'es', plugins: () => [licenseCheck()] },
  build: {
    rollupOptions: {
      // 한국어(/), 영어(/en/), 일본어(/jp/)에 같은 페이지가 하나씩 있다. 언어는 <html lang>, 안내 페이지의 종류는 <html data-page>로 정한다
      input: {
        main: entry('./index.html'),
        en: entry('./en/index.html'),
        ja: entry('./jp/index.html'),
        ...Object.fromEntries(
          ['privacy', 'licenses', 'sitemap'].flatMap((page) => [
            [page, entry(`./${page}/index.html`)],
            [`en-${page}`, entry(`./en/${page}/index.html`)],
            [`ja-${page}`, entry(`./jp/${page}/index.html`)],
          ]),
        ),
        // GitHub Pages가 없는 주소에서 보여 주는 페이지
        'not-found': entry('./404.html'),
      },
    },
  },
  // vitest 설정 — vitest가 자체 vite 타입을 써서 여기 타입과 맞지 않으므로 객체로 펼친다
  ...({
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      globals: true,
    },
  } as object),
}))
