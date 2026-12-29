/* Line Boil Studio 서비스 워커 (C9) — 빌드 때 vite.config.ts가 목록·버전을 채워 dist/sw.js로 만든다.
 *
 * - 설치: 앱 셸(HTML·JS·CSS·Worker·아이콘)을 미리 캐시 → 오프라인에서도 동작
 * - 페이지 이동: 네트워크 우선(새 버전 반영), 실패하면 저장해 둔 그 주소(licenses.txt, 안내 페이지)나 앱 화면
 * - 해시가 붙은 정적 파일: 캐시 우선
 * - 새 버전은 열린 탭이 모두 닫힌 뒤 활성화 (예전 탭이 지워진 파일을 찾지 않도록)
 */
const VERSION = '__VERSION__'
const BASE = '__BASE__'
const PRECACHE = __PRECACHE__
const CACHE = `line-boil-${VERSION}`
const RUNTIME = 'line-boil-runtime'

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE.map((p) => BASE + p))))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== RUNTIME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

function pageFor(url) {
  const dir = ['en/', 'jp/'].find((d) => url.pathname.startsWith(BASE + d)) ?? ''
  return BASE + dir + 'index.html'
}

/** 폴더 주소(privacy/)로 들어오면 저장해 둔 그 폴더의 index.html */
function indexOf(url) {
  return url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(
        async () =>
          (await caches.match(req)) ||
          (await caches.match(indexOf(url))) ||
          (await caches.match(pageFor(url))) ||
          Response.error(),
      ),
    )
    return
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          // 미리 캐시하지 않은 같은 출처 파일은 처음 받을 때 저장
          if (res.ok && res.type === 'basic') {
            const copy = res.clone()
            caches.open(RUNTIME).then((c) => c.put(req, copy))
          }
          return res
        }),
    ),
  )
})
