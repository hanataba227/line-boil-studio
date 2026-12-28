import { useEffect, useState } from 'react'

/** 지금 열린 화면의 코드가 서비스 워커의 저장 목록에 모두 들어갔는가 (목록은 한꺼번에 저장된다) */
async function precached(script: string): Promise<boolean> {
  for (const name of await caches.keys()) {
    // runtime에는 지나가며 저장한 파일만 있다 (scripts/sw-template.js)
    if (!name.startsWith('line-boil-') || name === 'line-boil-runtime') continue
    if (await (await caches.open(name)).match(script)) return true
  }
  return false
}

/**
 * 인터넷이 끊겨도 모든 기능을 쓸 수 있는가.
 * 처음 연 직후에는 나중에 불러오는 코드(MP4, 여러 장 한꺼번에)가 아직 없을 수 있다.
 * 새 버전이 나온 뒤에도 마찬가지라, 서비스 워커가 있는지만 보지 않고 지금 코드가 저장됐는지 본다.
 */
export function useOfflineReady(script = import.meta.url): boolean {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const sw = navigator.serviceWorker
    if (!sw || typeof caches === 'undefined') return
    let stopped = false
    const check = async () => {
      if (stopped || !sw.controller) return
      const saved = await precached(script).catch(() => false)
      if (saved && !stopped) setReady(true)
    }
    const watched = new Set<ServiceWorker>()
    const watch = (worker: ServiceWorker | null) => {
      if (!worker || watched.has(worker)) return
      watched.add(worker)
      worker.addEventListener('statechange', check)
    }
    sw.addEventListener('controllerchange', check)
    void sw.ready.then((reg) => {
      if (stopped) return
      watch(reg.installing)
      reg.addEventListener('updatefound', () => watch(reg.installing))
      void check()
    })
    return () => {
      stopped = true
      sw.removeEventListener('controllerchange', check)
      watched.forEach((w) => w.removeEventListener('statechange', check))
    }
  }, [script])
  return ready
}
