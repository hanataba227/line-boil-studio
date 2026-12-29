/**
 * 설정 링크(#v=1&…)로 받은 떨림
 *
 * - 손대기 전: 저장하지 않고 주소도 그대로 둔다. 구경만 하고 닫으면 원래 설정이 남는다.
 *   그림을 넣거나 받는 것은 손댄 것이 아니다.
 * - 손댄 뒤: 설정이나 무늬를 하나라도 바꾸면 그때부터 저장하고 주소를 정리한다.
 *   받은 떨림을 다시 골라도 되돌아가지 않는다.
 * - 열려 있는 화면에 붙여 넣은 링크는 바로 적용한다. 넣어 둔 그림은 남는다.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Messages } from '../i18n'
import { START_PARAMS, matchesPreset } from '../constants/presets'
import { randomSeed } from '../engine/rng'
import { onLayer } from './useLayer'
import { encodeSettings, readLink, saveSettings, storedSettings, type Settings, type SettingsLink } from '../state/persist'

/** 자세한 사용법과 자주 묻는 질문으로 가는 주소. 고른 구역의 id가 첫 묶음에 잡힌다 */
export const SECTION_HASH = /^#\/?(guide|faq)$/

const same = (a: Settings, b: Settings) => encodeSettings(a) === encodeSettings(b)

type AppliedLink = SettingsLink & { settings: Settings }
const applied = (link: SettingsLink | null): link is AppliedLink => !!link?.settings

interface Received {
  link: AppliedLink | null
  /** 링크를 열기 전의 내 설정 */
  mine: Settings | null
}
const NONE: Received = { link: null, mine: null }

interface Options {
  settings: Settings
  /** 여러 장 한꺼번에 창이 열려 있는 동안에는 붙여 넣은 링크를 미뤄 둔다 */
  paused: boolean
  /** 앱 안에서는 다른 브라우저로 옮길 때 따라가도록 손댄 뒤에도 주소를 남긴다 */
  inApp: boolean
  /** 화면의 설정과 무늬를 한 번에 바꾼다 */
  apply: (settings: Settings) => void
  notify: (message: string, ms?: number) => void
  fail: (message: string) => void
  t: Messages
}

export function useReceivedLink(options: Options) {
  const { settings, inApp } = options
  const [first] = useState(() => {
    const link = readLink(window.location.hash)
    const mine = storedSettings()
    return { link, mine, mp4ToGif: (applied(link) ? link : mine)?.mp4ToGif ?? false }
  })
  const [{ link, mine }, setReceived] = useState<Received>(() =>
    applied(first.link) ? { link: first.link, mine: first.mine } : NONE,
  )
  /** 손댄 링크. 새 링크가 오면 저절로 손대기 전이 된다 */
  const [touched, setTouched] = useState<SettingsLink | null>(null)
  const untouched = !!link && touched !== link && same(settings, link.settings)

  const latest = useRef({ ...options, link, mine, untouched })
  latest.current = { ...options, link, mine, untouched }

  /** 주소를 지금 화면에 맞춘다: 남겨 둘 받은 링크가 있으면 그 링크, 없으면 비운다 */
  const tidy = useCallback(() => {
    const { link, untouched, inApp } = latest.current
    const hash = link && (untouched || inApp) ? link.raw : ''
    history.replaceState(null, '', window.location.pathname + window.location.search + hash)
  }, [])

  useEffect(() => {
    if (link && touched !== link) {
      if (untouched) return
      setTouched(link)
      if (!inApp) tidy()
    }
    saveSettings(settings)
    // settings는 그릴 때마다 새 객체일 수 있다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.params, settings.seed, link, touched, untouched, inApp, tidy])

  useEffect(() => {
    const { fail, notify, t } = latest.current
    if (first.link?.problem) {
      fail(t.app.linkProblem[first.link.problem])
      if (!first.link.settings) tidy()
    } else if (first.mp4ToGif) notify(t.app.mp4ToGif, 10_000)
  }, [first, tidy])

  const goBack = useCallback(() => {
    const { untouched, mine, apply, notify, t } = latest.current
    // 손대기 전이면 저장된 설정이 그대로 있다. 다른 탭에서 그사이 바꿨을 수 있어 다시 읽는다
    const back = (untouched ? storedSettings() : null) ?? mine ?? { params: START_PARAMS, seed: randomSeed() }
    history.replaceState(null, '', window.location.pathname + window.location.search)
    apply({ params: back.params, seed: back.seed })
    setReceived(NONE)
    notify(t.app.backDone)
  }, [])

  /** 창이 열려 있는 동안 주소가 바뀌었는가 */
  const waiting = useRef(false)
  const readAddress = useCallback(() => {
    const { link, mine, untouched, paused, settings, apply, notify, fail, t } = latest.current
    const hash = window.location.hash
    if (SECTION_HASH.test(hash)) return
    // 칠하는 창의 기록을 지나는 중에도 미룬다. 원래 기록에 닿으면 resume이 읽는다
    if (paused || onLayer()) {
      waiting.current = true
      return
    }
    waiting.current = false
    const next = readLink(hash)
    if (!next) {
      // 뒤로 가기로 링크가 사라졌다
      if (untouched) goBack()
      return
    }
    if (untouched && hash === link?.raw) return
    if (!applied(next)) {
      tidy()
      fail(t.app.linkProblem[next.problem ?? 'unreadable'])
      return
    }
    // 구경하던 중에 또 받았으면 처음의 내 설정을 그대로 기억한다
    const before = untouched ? mine : settings
    // 설정보다 링크를 먼저 바꾸면, 비교를 닫으며 중간에 한 번 그려질 때 손댄 것으로 보인다
    apply(next.settings)
    setReceived({ link: next, mine: before })
    if (next.problem) {
      fail(t.app.linkProblem[next.problem])
      return
    }
    const mineAgain = !!before && same(before, next.settings)
    const news = [!mineAgain && t.app.switched, next.mp4ToGif && t.app.mp4ToGif].filter(Boolean).join(' ')
    if (news) notify(news, next.mp4ToGif ? 10_000 : undefined)
  }, [goBack, tidy])

  useEffect(() => {
    // 브라우저가 이전 화면을 되살리면 그사이 다른 화면에서 저장한 설정으로 돌아가야 한다
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted && latest.current.untouched) setReceived((r) => ({ ...r, mine: storedSettings() ?? r.mine }))
    }
    window.addEventListener('hashchange', readAddress)
    window.addEventListener('pageshow', onShow)
    return () => {
      window.removeEventListener('hashchange', readAddress)
      window.removeEventListener('pageshow', onShow)
    }
  }, [readAddress])

  /** 떨림과 무늬가 받은 그대로인가. 파일 설정은 보지 않는다 */
  const intact = !!link && settings.seed === link.settings.seed && matchesPreset(settings.params, link.settings.params)
  const mineToo = !!link && !!mine && same(mine, link.settings)
  return {
    /** 받은 떨림이라고 알릴 때. 끝이 잘린 링크와 내가 만든 링크는 아니다 */
    received: intact && !link.problem && !mineToo,
    /** 돌아갈 만한 내 설정이 있을 때. 무늬는 화면을 열기만 해도 저장되므로 처음 설정과는 떨림만 비교한다 */
    canGoBack: intact && !!mine && !mineToo && !same({ ...mine, seed: 0 }, { params: START_PARAMS, seed: 0 }),
    goBack,
    /** 언어를 바꿀 때 주소에 붙일 받은 링크 */
    hash: untouched ? link.raw : '',
    tidy,
    /** 창을 닫은 뒤, 미뤄 둔 링크가 있으면 적용한다 */
    resume: useCallback(() => {
      if (waiting.current) readAddress()
    }, [readAddress]),
  }
}
