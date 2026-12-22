/**
 * 변형 보기 칸 프레임 (CPU 경로)
 *
 * - 칸마다 WebGL 컨텍스트를 만들 수 없으므로(브라우저 제한) 칸은 Worker 'frames' 작업으로 렌더한다.
 *   긴 변 240px이라 칸당 수십 ms 수준이다.
 * - 칸을 차례로 렌더하고, 끝난 칸부터 바로 보여 준다. 새 프레임이 나올 때까지는 이전 프레임을 유지한다
 *   (슬라이더를 움직이는 동안 깜빡이지 않게).
 * - 이미지·배경·여백·비율이 바뀌면 원본을 다시 준비하고, 진행 중인 작업은 취소한다.
 * - 결과는 (원본, 시드, 프레임 모양 값)으로 캐시한다. 칸을 다시 섞어도 남긴 칸은 다시 만들지 않는다.
 */

import { useEffect, useRef, useState } from 'react'
import type { ImageFile, ProcessingParams } from '../types'
import { loadImage, rasterize } from '../engine/image'
import { buildSpec } from '../engine/spec'
import { canvasFill, canvasKey, previewPlacement, type CanvasParams } from '../engine/canvas'
import { isAbortError, renderPreviewFrames } from '../engine/frame-client'

/** 칸 하나의 긴 변 (단일 미리보기는 480px) */
export const VARIATION_PX = 240
const DEBOUNCE_MS = 180
/** 240px × 12프레임 ≈ 2.8MB — 9칸 두 벌 정도만 남긴다 */
const CACHE_MAX = 18

export interface VariationItem {
  key: string
  params: ProcessingParams
  seed: number
}

export type VariationFrames = Record<string, ImageData[]>

/** 프레임 모양에 영향을 주는 값만 (fps는 재생 속도라 제외) */
const shapeKey = (p: ProcessingParams, seed: number) =>
  [seed, p.frameCount, p.strength, p.scale, p.blurRatio, p.style, p.lineOnly ? 1 : 0, p.lineOnly ? p.lineSensitivity : '-'].join(',')

export function useVariationFrames(
  imageFile: ImageFile | null,
  /** 캔버스(배경·여백·비율) 설정 — 모든 칸이 같이 쓴다 */
  canvasParams: CanvasParams,
  items: VariationItem[],
  /** 긴 변 (일괄 처리 첫 파일 미리보기는 160px) */
  maxPx = VARIATION_PX,
): { frames: VariationFrames; rendering: boolean } {
  const [src, setSrc] = useState<{ id: number; data: ImageData; factor: number } | null>(null)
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
    setFrames({})
    let cancelled = false
    loadImage(imageFile.dataUrl)
      .then((img) => {
        if (cancelled) return
        const place = previewPlacement(imageFile.width, imageFile.height, canvasParams, maxPx)
        srcInputs.current = { imageFile, canvas, maxPx }
        setSrc({ id: ++seq.current, data: rasterize(img, place, canvasFill(canvasParams)), factor: place.factor })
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
  const itemsKey = items.map((it) => `${it.key}=${shapeKey(it.params, it.seed)}`).join('|')
  useEffect(() => {
    if (!src || !imageFile) return
    const keyOf = (it: VariationItem) => `${src.id}|${shapeKey(it.params, it.seed)}`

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
          const spec = buildSpec(it.params, imageFile.width, imageFile.height, src.factor)
          const res = await renderPreviewFrames(src.data, spec, it.seed, { signal: ctrl.signal })
          cache.current.set(keyOf(it), res)
          if (cache.current.size > CACHE_MAX) cache.current.delete(cache.current.keys().next().value!)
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
  }, [src, imageFile, itemsKey])

  return { frames, rendering }
}
