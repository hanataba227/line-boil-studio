/**
 * 프리셋 썸네일 프레임
 *
 * - 업로드한 이미지(없으면 예시 이미지)에서 선이 많은 조각을 잘라 (화면에 띄운 크기에 맞춰 축소)
 * - 프리셋마다 같은 시드로 프레임을 만든다 (Worker 'frames' 작업, 차례대로)
 * - 실시간 미리보기를 늦추지 않도록 잠깐 기다렸다가 브라우저가 한가할 때 시작한다
 * - 결과는 (조각, 시드, 프리셋 값)으로 캐시하고, 이미지·시드가 바뀌면 진행 중인 작업을 취소한다
 */

import { useEffect, useRef, useState } from 'react'
import type { ImageFile, PresetParams } from '../types'
import { DEFAULT_PARAMS, frameKey } from '../constants/presets'
import { loadImage } from '../engine/image'
import { buildCropSpec } from '../engine/spec'
import { THUMB_PX, thumbnailSource, type ThumbSource } from '../engine/thumb'
import { isAbortError, renderPreviewFrames } from '../engine/frame-client'

export interface ThumbItem {
  key: string
  params: PresetParams
}

export type ThumbFrames = Record<string, ImageData[]>

const START_DELAY_MS = 400
const CACHE_MAX = 64

const exampleUrl = () => `${import.meta.env.BASE_URL}example_input.jpg`

function idle(fn: () => void): () => void {
  const w = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
    cancelIdleCallback?: (id: number) => void
  }
  if (w.requestIdleCallback) {
    const id = w.requestIdleCallback(fn, { timeout: 1000 })
    return () => w.cancelIdleCallback?.(id)
  }
  const id = setTimeout(fn, 0)
  return () => clearTimeout(id)
}

export function usePresetThumbnails(imageFile: ImageFile | null, items: ThumbItem[], seed: number): ThumbFrames {
  const [source, setSource] = useState<(ThumbSource & { id: string }) | null>(null)
  const [thumbs, setThumbs] = useState<ThumbFrames>({})
  const cache = useRef(new Map<string, ImageData[]>())
  const sourceSeq = useRef(0)

  // 1) 원본 조각 준비
  const url = imageFile?.dataUrl ?? exampleUrl()
  useEffect(() => {
    let cancelled = false
    setSource(null)
    loadImage(url)
      .then((img) => {
        if (cancelled) return
        setSource({ id: String(++sourceSeq.current), ...thumbnailSource(img) })
      })
      .catch(() => {
        // 썸네일은 보조 기능 — 실패하면 그냥 비워 둔다
      })
    return () => {
      cancelled = true
    }
  }, [url])

  // 2) 프리셋별 프레임 (없는 것만 차례로)
  const itemsKey = items.map((it) => `${it.key}=${frameKey(it.params)}`).join('|')
  useEffect(() => {
    if (!source) return
    const ctrl = new AbortController()
    const keyOf = (it: ThumbItem) => `${source.id}|${seed}|${frameKey(it.params)}`

    // 캐시에 있는 것은 바로 보여 주고, 나머지는 새 프레임이 나올 때까지 이전 것을 유지한다
    const ready: ThumbFrames = {}
    for (const it of items) {
      const hit = cache.current.get(keyOf(it))
      if (hit) ready[it.key] = hit
    }
    setThumbs((prev) => Object.fromEntries(items.flatMap((it) => {
      const f = ready[it.key] ?? prev[it.key]
      return f ? [[it.key, f]] : []
    })))

    const todo = items.filter((it) => !ready[it.key])
    if (todo.length === 0) return

    let cancelIdle = () => {}
    const timer = setTimeout(() => {
      cancelIdle = idle(async () => {
        const { origW, origH, side } = source
        for (const it of todo) {
          if (ctrl.signal.aborted) return
          try {
            const spec = buildCropSpec({ ...DEFAULT_PARAMS, ...it.params }, origW, origH, side, THUMB_PX)
            const frames = await renderPreviewFrames(source.data, spec, seed, { signal: ctrl.signal })
            const k = keyOf(it)
            cache.current.set(k, frames)
            if (cache.current.size > CACHE_MAX) cache.current.delete(cache.current.keys().next().value!)
            setThumbs((prev) => ({ ...prev, [it.key]: frames }))
          } catch (err) {
            if (isAbortError(err)) return
            // 한 프리셋이 실패해도 나머지는 계속
          }
        }
      })
    }, START_DELAY_MS)

    return () => {
      clearTimeout(timer)
      cancelIdle()
      ctrl.abort()
    }
    // items는 itemsKey로 비교한다 (렌더마다 새 배열)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, seed, itemsKey])

  return thumbs
}
