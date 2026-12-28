/**
 * 변형 보기 칸 프레임 (CPU 경로)
 *
 * - 칸마다 WebGL 컨텍스트를 만들 수 없으므로(브라우저 제한) 칸은 Worker 'frames' 작업으로 렌더한다.
 *   긴 변 240~400px이라 칸당 수십 ms 수준이다.
 * - 칸을 차례로 렌더하고, 끝난 칸부터 바로 보여 준다. 새 프레임이 나올 때까지는 이전 프레임을 유지한다
 *   (슬라이더를 움직이는 동안 깜빡이지 않게).
 * - 이미지·배경·여백·비율이 바뀌면 원본을 다시 준비하고, 진행 중인 작업은 취소한다.
 * - 결과는 (원본, 칠한 것, 시드, 프레임 모양 값)으로 캐시한다. 칸을 다시 섞어도 남긴 칸은 다시 만들지 않는다.
 */

import { useEffect, useRef, useState } from 'react'
import type { ImageFile, ProcessingParams } from '../types'
import { frameKey, needsLineMap } from '../constants/presets'
import { loadImage, rasterize } from '../engine/image'
import { lineMapFor } from '../engine/lines'
import { buildSpec, withMaps } from '../engine/spec'
import { canvasFill, canvasKey, previewPlacement, type CanvasParams, type Placement } from '../engine/canvas'
import { isAbortError, renderPreviewFrames } from '../engine/frame-client'
import type { HoldMask } from '../state/hold-mask'
import { useHoldVersion } from './useHoldVersion'

/** 칸 하나의 긴 변. 칸이 4개면 하나하나가 크게 보인다 */
export const VARIATION_PX = 240
export const VARIATION_LARGE_PX = 400
const DEBOUNCE_MS = 180
/** 저장해 두는 프레임의 전체 용량 (장수가 많은 떨림은 칸 하나가 수 MB다) */
const CACHE_BYTES = 64 * 1024 * 1024

export interface VariationItem {
  key: string
  params: ProcessingParams
  seed: number
}

export type VariationFrames = Record<string, ImageData[]>

const bytesOf = (frames: ImageData[]) => frames.reduce((n, f) => n + f.data.length, 0)

const shapeKey = (p: ProcessingParams, seed: number) => `${seed},${frameKey(p)}`

export function useVariationFrames(
  imageFile: ImageFile | null,
  /** 캔버스(배경·여백·비율) 설정 — 모든 칸이 같이 쓴다 */
  canvasParams: CanvasParams,
  items: VariationItem[],
  /** 긴 변 (일괄 처리 첫 파일 미리보기는 160px) */
  maxPx = VARIATION_PX,
  /** 이 그림에 칠해 둔 떨지 않을 곳 */
  hold: HoldMask | null = null,
): { frames: VariationFrames; rendering: boolean } {
  const [src, setSrc] = useState<{
    id: number
    data: ImageData
    place: Placement
    imageFile: ImageFile
    canvas: string
  } | null>(null)
  const [frames, setFrames] = useState<VariationFrames>({})
  const [rendering, setRendering] = useState(false)
  const cache = useRef(new Map<string, ImageData[]>())
  const seq = useRef(0)
  const active = items.length > 0
  const canvas = canvasKey(canvasParams)

  // 1) 축소 원본 (변형 보기를 열었을 때만). 닫았다 다시 열 때 입력이 같으면 그대로 써서 캐시를 살린다
  const srcInputs = useRef<{ imageFile: ImageFile; canvas: string; maxPx: number } | null>(null)
  useEffect(() => {
    if (!imageFile) {
      srcInputs.current = null
      setSrc(null)
      setFrames({})
      return
    }
    if (!active) return
    const cur = srcInputs.current
    if (cur && cur.imageFile === imageFile && cur.canvas === canvas && cur.maxPx === maxPx) return
    srcInputs.current = null
    setSrc(null)
    // 해상도만 바뀌면 새 프레임이 나올 때까지 이전 프레임을 보여 준다
    if (!cur || cur.imageFile !== imageFile || cur.canvas !== canvas) setFrames({})
    let cancelled = false
    loadImage(imageFile.dataUrl)
      .then((img) => {
        if (cancelled) return
        const place = previewPlacement(imageFile.width, imageFile.height, canvasParams, maxPx)
        srcInputs.current = { imageFile, canvas, maxPx }
        setSrc({
          id: ++seq.current,
          data: rasterize(img, place, canvasFill(canvasParams)),
          place,
          imageFile,
          canvas,
        })
      })
      .catch(() => {
        // 실패하면 칸이 자리 표시로 남는다 — 단일 미리보기에서 오류를 보여 준다
      })
    return () => {
      cancelled = true
    }
    // canvasParams는 canvas 키로 비교한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageFile, canvas, active, maxPx])

  // 2) 칸 프레임
  const holdVersion = useHoldVersion(hold)
  const itemsKey = items.map((it) => `${it.key}=${shapeKey(it.params, it.seed)}`).join('|')
  useEffect(() => {
    // 원본을 새로 준비하는 동안 캐시에 남은 이전 그림을 꺼내지 않는다
    if (!src || !imageFile || src.imageFile !== imageFile || src.canvas !== canvas) return
    // 만드는 동안 더 칠해도 섞이지 않게 사본을 쓴다
    const held = hold?.image === imageFile ? hold.snapshot() : null
    const keyOf = (it: VariationItem) => `${src.id}|${held ? holdVersion : 0}|${shapeKey(it.params, it.seed)}`

    const ready: VariationFrames = {}
    for (const it of items) {
      const hit = cache.current.get(keyOf(it))
      if (hit) ready[it.key] = hit
    }
    setFrames((prev) =>
      Object.fromEntries(
        items.flatMap((it) => {
          const f = ready[it.key] ?? prev[it.key]
          return f ? [[it.key, f]] : []
        }),
      ),
    )
    const todo = items.filter((it) => !ready[it.key])
    if (todo.length === 0) {
      setRendering(false)
      return
    }

    const ctrl = new AbortController()
    const timer = setTimeout(async () => {
      setRendering(true)
      for (const it of todo) {
        if (ctrl.signal.aborted) return
        try {
          const lines = needsLineMap(it.params) ? await lineMapFor(imageFile, it.params.lineSensitivity) : null
          if (ctrl.signal.aborted) return
          const spec = withMaps(buildSpec(it.params, imageFile.width, imageFile.height, src.place.factor), src.place, { lines, hold: held })
          const res = await renderPreviewFrames(src.data, spec, it.seed, { signal: ctrl.signal })
          cache.current.set(keyOf(it), res)
          let total = 0
          for (const f of cache.current.values()) total += bytesOf(f)
          for (const [k, f] of cache.current) {
            if (total <= CACHE_BYTES || f === res) break
            total -= bytesOf(f)
            cache.current.delete(k)
          }
          setFrames((prev) => ({ ...prev, [it.key]: res }))
        } catch (err) {
          if (isAbortError(err)) return
          // 한 칸이 실패해도 나머지는 계속
        }
      }
      if (!ctrl.signal.aborted) setRendering(false)
    }, DEBOUNCE_MS)

    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
    // items는 itemsKey로 비교한다 (렌더마다 새 배열)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, imageFile, canvas, itemsKey, hold, holdVersion])

  return { frames, rendering }
}
