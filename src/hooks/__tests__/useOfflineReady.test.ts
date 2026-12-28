import { afterEach, describe, it, expect, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { useOfflineReady } from '../useOfflineReady'

const SCRIPT = 'https://site/assets/main-new.js'

/** 저장소 이름 → 들어 있는 주소 */
function setup(stores: Record<string, string[]>, controller: object | null = {}) {
  const worker = new EventTarget()
  const reg = Object.assign(new EventTarget(), { installing: worker })
  const sw = Object.assign(new EventTarget(), { controller, ready: Promise.resolve(reg) })
  Object.defineProperty(navigator, 'serviceWorker', { value: sw, configurable: true })
  vi.stubGlobal('caches', {
    keys: async () => Object.keys(stores),
    open: async (name: string) => ({ match: async (url: string) => (stores[name].includes(url) ? {} : undefined) }),
  })
  return { sw, worker, stores }
}
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))

afterEach(() => {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'serviceWorker')
})

describe('useOfflineReady', () => {
  it('서비스 워커를 쓸 수 없으면 준비되지 않은 것이다', async () => {
    const { result } = renderHook(() => useOfflineReady(SCRIPT))
    await settle()
    expect(result.current).toBe(false)
  })

  it('지금 코드가 저장돼 있으면 준비된 것이다', async () => {
    setup({ 'line-boil-abc': [SCRIPT] })
    const { result } = renderHook(() => useOfflineReady(SCRIPT))
    await waitFor(() => expect(result.current).toBe(true))
  })

  it('예전 버전만 저장됐거나 지나가며 저장한 것이면 아직이고, 새 버전 설치가 끝나면 바뀐다', async () => {
    const { worker, stores } = setup({ 'line-boil-old': ['https://site/assets/main-old.js'], 'line-boil-runtime': [SCRIPT] })
    const { result } = renderHook(() => useOfflineReady(SCRIPT))
    await settle()
    expect(result.current).toBe(false)
    stores['line-boil-new'] = [SCRIPT]
    act(() => void worker.dispatchEvent(new Event('statechange')))
    await waitFor(() => expect(result.current).toBe(true))
  })

  it('처음 방문이면 서비스 워커가 화면을 맡은 뒤에 준비된다', async () => {
    const { sw } = setup({ 'line-boil-abc': [SCRIPT] }, null)
    const { result } = renderHook(() => useOfflineReady(SCRIPT))
    await settle()
    expect(result.current).toBe(false)
    sw.controller = {}
    act(() => void sw.dispatchEvent(new Event('controllerchange')))
    await waitFor(() => expect(result.current).toBe(true))
  })
})
