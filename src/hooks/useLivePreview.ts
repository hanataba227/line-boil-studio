/**
 * 실시간 미리보기 (CPU / Worker)
 *
 * 이미지·파라미터·시드가 바뀌면 축소 해상도에서 프레임을 다시 만들고(디바운스),
 * 캔버스에 fps 속도로 반복 재생한다. 최종 출력과 같은 RenderSpec 규칙을 쓰므로
 * 같은 시드면 같은 모양이다.
 */

import { useEffect, useRef, useState, type RefObject } from 'react'
import type { ImageFile, ProcessingParams } from '../types'
import { PREVIEW_MAX_PX } from '../constants/presets'
import { fitWithin } from '../utils/dpi'
import { loadImage, rasterize } from '../engine/image'
import { isAbortError, renderPreviewFrames } from '../engine/frame-client'
import { buildSpec, scaledPadding } from '../engine/spec'

const DEBOUNCE_MS = 180

export interface LivePreviewState {
  isRendering: boolean
  error: string | null
}

export function useLivePreview(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  imageFile: ImageFile | null,
  params: ProcessingParams,
  seed: number,
  playing = true,
): LivePreviewState {
  const [src, setSrc] = useState<{ data: ImageData; factor: number } | null>(null)
  const [frames, setFrames] = useState<ImageData[]>([])
  const [isRendering, setIsRendering] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { background, padding } = params

  // 1) 이미지/배경/여백이 바뀌면 축소 원본 준비
  useEffect(() => {
    setFrames([])
    setSrc(null)
    if (!imageFile) return
    let cancelled = false
    loadImage(imageFile.dataUrl)
      .then((img) => {
        if (cancelled) return
        const { w, h } = fitWithin(imageFile.width, imageFile.height, PREVIEW_MAX_PX)
        const factor = w / imageFile.width
        setSrc({ data: rasterize(img, w, h, background, scaledPadding(padding, factor)), factor })
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      })
    return () => {
      cancelled = true
    }
  }, [imageFile, background, padding])

  // 2) 효과 파라미터/시드가 바뀌면 프레임 재생성 (fps는 재생에만 영향)
  const { frameCount, strength, scale, blurRatio, style, lineOnly, lineSensitivity } = params
  useEffect(() => {
    if (!src || !imageFile) return
    const ctrl = new AbortController()
    const spec = buildSpec(
      { ...params, frameCount, strength, scale, blurRatio, style, lineOnly, lineSensitivity, padding },
      imageFile.width,
      imageFile.height,
      src.factor,
    )
    const timer = setTimeout(() => {
      setIsRendering(true)
      setError(null)
      renderPreviewFrames(src.data, spec, seed, { signal: ctrl.signal })
        .then((res) => {
          setFrames(res)
          setIsRendering(false)
        })
        .catch((err: unknown) => {
          if (isAbortError(err)) return
          setError(err instanceof Error ? err.message : String(err))
          setIsRendering(false)
        })
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
    // params 전체가 아니라 프레임 모양에 영향을 주는 값만 의존
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, imageFile, frameCount, strength, scale, blurRatio, style, lineOnly, lineSensitivity, padding, seed])

  // 3) 캔버스 재생
  const fps = params.fps
  const frameIdx = useRef(0)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || frames.length === 0) return
    const { width, height } = frames[0]
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const draw = () => {
      frameIdx.current = (frameIdx.current + 1) % frames.length
      ctx.putImageData(frames[frameIdx.current], 0, 0)
    }
    draw()
    if (!playing) return
    const id = setInterval(draw, 1000 / fps)
    return () => clearInterval(id)
  }, [canvasRef, frames, fps, playing])

  return { isRendering, error }
}
