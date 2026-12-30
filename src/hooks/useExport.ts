/**
 * 받기 — 버튼 한 번으로 만들고 바로 저장한다
 *
 * - 만들어 둔 파일은 그림·설정·무늬가 그대로인 동안만 남겨 "다시 받기"로 쓴다 (state.file).
 * - 비교 화면에서 칸을 체크했으면 고른 칸들을 만든다. 하나면 파일, 여럿이면 ZIP.
 * - 만드는 중에 설정을 바꾸면 누른 순간의 설정으로 끝까지 만들어 저장하고, 남겨 두지는 않는다.
 */

import { useCallback, useEffect, useMemo, useRef, type Dispatch } from 'react'
import type { ImageFile, ProcessingParams, SavedFile } from '../types'
import type { HoldMask } from '../state/hold-mask'
import type { Action, ExtendedAppState } from '../state/reducer'
import { encodeSettings } from '../state/persist'
import { cellParams, cellTag, type VariationState } from '../state/variations'
import { SPRITE_TOO_BIG, exportAnimation, sheetDims } from '../engine/encoder'
import { isAbortError } from '../engine/frame-client'
import { MP4_UNSUPPORTED, supportsMp4 } from '../engine/mp4-dims'
import { findPurpose, isPlace, kakaoSeconds } from '../constants/purposes'
import { errorDetail } from '../utils/error-detail'
import { revokeLater, saveUrl } from '../utils/download'
import { doneText, type Made } from '../utils/done-text'
import { useHoldVersion } from './useHoldVersion'
import { track } from '../analytics'
import { PARAM_LIMITS } from '../constants/presets'
import type { Messages } from '../i18n'

interface Options {
  state: ExtendedAppState
  dispatch: Dispatch<Action>
  vars: VariationState
  /** 지금 그림에 칠해 둔 떨지 않을 곳 */
  hold: HoldMask
  /** 지금 떨림이 받은 링크 그대로인가 */
  received: boolean
  inApp: boolean
  /** 잠깐 보여 주는 안내 */
  notify: (message: string) => void
  /** 만들기가 끝났다는 안내. 보고 있던 링크 안내는 지우지 않는다 */
  report: (message: string) => void
  t: Messages
}

function errorText(err: unknown, img: ImageFile, params: ProcessingParams, t: Messages): string {
  const raw = err instanceof Error ? err.message : String(err)
  // 크기를 줄이거나 GIF로 받으라고 하면 고른 용도에 맞지 않는다
  if (raw === MP4_UNSUPPORTED) return findPurpose(params) ? t.purpose.mp4Failed : t.app.mp4Unsupported
  if (raw === SPRITE_TOO_BIG) {
    const s = sheetDims(img, params)
    return t.output.spriteTooBig(s.width, s.height)
  }
  if (err instanceof RangeError || /out of memory|allocation/i.test(raw)) return t.batch.errMemory
  return t.app.failed(errorDetail(t, raw))
}

export function useExport({ state, dispatch, vars, hold, received, inApp, notify, report, t }: Options) {
  const { imageFile, params, seed, file } = state
  const abort = useRef<AbortController | null>(null)
  /** 비교 화면에서 체크한 칸 */
  const picks = useMemo(() => (vars.open && imageFile ? vars.cells.filter((c) => c.selected) : []), [vars, imageFile])
  const pickKey = picks.map((c) => `${c.key}:${c.seed}`).join()

  const purpose = findPurpose(params)
  /** 카카오 도구에 적을 장면 시간. 떨림마다 속도가 달라 여러 칸이면 하나로 말할 수 없다 */
  const frameSeconds = () => {
    const all = new Set((picks.length > 0 ? picks.map((c) => cellParams(c, params)) : [params]).map((p) => kakaoSeconds(p.fps)))
    return all.size === 1 ? [...all][0] : 'mixed'
  }
  const describe = (made: Made) =>
    doneText(made, t, {
      place: isPlace(purpose) ? purpose : null,
      kakao: purpose === 'kakao' ? frameSeconds() : undefined,
      fewer: (picks.length === 1 ? cellParams(picks[0], params) : params).frameCount > PARAM_LIMITS.frameCount.min,
      mp4: supportsMp4(),
      inApp,
    })

  const latest = useRef({ params, seed, pickKey })
  latest.current = { params, seed, pickKey }

  /** 지금 금색 버튼이 가리키는 것과 같은 파일 */
  const ready = file && file.picked === pickKey ? file : null

  /** 받기를 막는 이유. 고른 칸은 떨림마다 장수가 달라 만들면서 확인한다 */
  const blocked = useMemo(() => {
    if (!imageFile || picks.length > 0 || params.outputFormat !== 'SPRITE') return null
    const s = sheetDims(imageFile, params)
    return s.tooBig ? t.output.spriteTooBig(s.width, s.height) : null
  }, [imageFile, params, picks.length, t])

  useEffect(() => {
    if (!file) return
    return () => revokeLater(file.objectUrl)
  }, [file])

  useEffect(() => () => abort.current?.abort(), [])

  const cancel = useCallback(() => {
    abort.current?.abort()
    dispatch({ type: 'STOP' })
    dispatch({ type: 'SET_ERROR', payload: null })
  }, [dispatch])

  // 칠한 것이 바뀌면 만들어 둔 파일은 화면과 다르다
  const holdVersion = useHoldVersion(hold)
  useEffect(() => {
    if (holdVersion > 0) dispatch({ type: 'HOLD_CHANGED' })
  }, [hold, holdVersion, dispatch])

  const make = async (img: ImageFile) => {
    abort.current?.abort()
    const ctrl = new AbortController()
    abort.current = ctrl
    dispatch({ type: 'START' })
    let lastPct = -1
    const held = hold.image === img ? hold.snapshot() : null
    const opts = {
      hold: held,
      signal: ctrl.signal,
      onProgress: (p: number) => {
        const pct = Math.round(p * 100)
        if (pct === lastPct || ctrl.signal.aborted) return
        lastPct = pct
        dispatch({ type: 'PROGRESS', payload: p })
      },
    }
    try {
      let made: Made & Pick<SavedFile, 'filename'>
      if (picks.length > 0) {
        const { exportVariations } = await import('../engine/batch')
        const items = picks.map((c) => ({ params: cellParams(c, params), seed: c.seed, tag: cellTag(c) }))
        made = await exportVariations(img, items, opts)
      } else {
        made = await exportAnimation(img, params, seed, opts)
      }
      // 끝나기 직전에 취소했거나 그림을 바꿨으면 뒤늦게 저장하지 않는다
      if (ctrl.signal.aborted) return
      const { blob, filename, done, failed, sizes, fitted, fittedCount, solid } = made
      const objectUrl = URL.createObjectURL(blob)
      saveUrl(objectUrl, filename)
      track(picks.length > 0 ? 'variation-download' : `generate-${params.outputFormat}`)
      if (purpose) track(`purpose-${purpose}`)
      if (received && picks.length === 0) track('link-make')
      if (held) track('pin-make')
      if (picks.length === 0 && params.lineOnly && params.lineVer === 1) track('line-old-make')
      if (encodeSettings(latest.current) !== encodeSettings({ params, seed }) || hold.version !== holdVersion) {
        revokeLater(objectUrl)
        dispatch({ type: 'STOP' })
        report([failed && t.compare.saved(done ?? 0, failed), t.get.stale, inApp && t.get.inAppDone].filter(Boolean).join(' '))
        return
      }
      dispatch({ type: 'DONE', payload: { blob, objectUrl, filename, picked: pickKey, done, failed, sizes, fitted, fittedCount, solid } })
      // 만드는 동안 비교를 닫거나 체크를 바꿨으면 "다시 받기"가 나오지 않으므로 결과를 따로 알린다
      if (latest.current.pickKey !== pickKey) report(describe(made))
    } catch (err) {
      if (isAbortError(err) || ctrl.signal.aborted) return
      dispatch({ type: 'STOP' })
      dispatch({ type: 'SET_ERROR', payload: errorText(err, img, picks[0] ? cellParams(picks[0], params) : params, t) })
    }
  }

  /** 금색 버튼 (그림이 있을 때) */
  const get = () => {
    if (state.isProcessing) return
    if (!imageFile) dispatch({ type: 'SET_ERROR', payload: t.app.needImage })
    else if (ready) {
      dispatch({ type: 'SET_ERROR', payload: null })
      saveUrl(ready.objectUrl, ready.filename)
    }
    else if (!blocked) void make(imageFile)
  }

  // 파일 공유를 지원하는 기기에서만. 골라 받은 파일은 공유하지 않는다
  const shareFile = useMemo(() => {
    if (!ready || ready.picked || typeof File === 'undefined') return null
    const f = new File([ready.blob], ready.filename, { type: ready.blob.type })
    return navigator.canShare?.({ files: [f] }) ? f : null
  }, [ready])

  const share = shareFile
    ? async () => {
        try {
          await navigator.share({ files: [shareFile], title: t.header.name })
          track('share')
        } catch (err) {
          if (isAbortError(err)) return // 사용자가 닫음
          notify(t.app.shareFailed)
        }
      }
    : null

  return { ready, done: ready ? describe(ready) : '', picked: picks.length, blocked, get, cancel, share }
}
