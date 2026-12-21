import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

const BASE = '/line-boil-studio/'
const entry = (p: string) => fileURLToPath(new URL(p, import.meta.url))

/** public 폴더에서 함께 미리 캐시할 파일 (예시·OG 이미지는 제외 — 처음 볼 때 캐시) */
const PUBLIC_PRECACHE = [
  'favicon.svg',
  'manifest.webmanifest',
  'en/manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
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
      const precache = [...files, ...PUBLIC_PRECACHE]
      const source = readFileSync(entry('./scripts/sw-template.js'), 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__BASE__', BASE)
        .replace('__PRECACHE__', JSON.stringify(precache, null, 2))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

export default defineConfig({
  base: BASE,
  plugins: [react(), serviceWorker()],
  // Worker 안에서 MP4 인코더(mediabunny)를 필요할 때만 불러오려면 ES 모듈 Worker여야 한다
  worker: { format: 'es' },
  build: {
    rollupOptions: {
      // 한국어(/)와 영어(/en/) 두 페이지 — 같은 앱, <html lang>으로 언어 결정
      input: { main: entry('./index.html'), en: entry('./en/index.html') },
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
})
