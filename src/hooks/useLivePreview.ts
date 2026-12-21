/**
 * 실시간 미리보기
 *
 * 이미지·파라미터·시드가 바뀌면 축소 해상도에서 프레임을 다시 만들고(디바운스),
 * 캔버스에 fps 속도로 반복 재생한다. 파라미터는 원본 대비 축소 배율만큼
 * 함께 줄이므로 같은 시드의 최종 출력과 같은 모양이 나온다.
 */

import { useEffect, useRef, useState, type RefObject } from 'react'
import type { Background, EffectParams, ImageFile } from '../types'
import { PREVIEW_MAX_PX } from '../constants/presets'
import { fitWithin } from '../utils/dpi'
import { loadImage, rasterize } from '../engine/image'
import { isAbortError, runFrameJob } from '../engine/frame-client'

const DEBOUNCE_MS = 180

export interface LivePreviewState {
  isRendering: boolean
  error: string | null
  size: { w: number; h: number } | null
}

export function useLivePreview(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  imageFile: ImageFile | null,
  effect: EffectParams,
  background: Background,
  seed: number,
  enabled: boolean,
): LivePreviewState {
  const [src, setSrc] = useState<{ data: ImageData; factor: number } | null>(null)
  const [frames, setFrames] = useState<ImageData[]>([])
  const [isRendering, setIsRendering] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // 1) 이미지/배경이 바뀌면 축소 원본 준비
  useEffect(() => {
    setFrames([])
    setSrc(null)
    if (!imageFile) return
    let cancelled = false
    loadImage(imageFile.dataUrl)
      .then((img) => {
        if (cancelled) return
        const { w, h } = fitWithin(imageFile.width, imageFile.height, PREVIEW_MAX_PX)
        setSrc({ data: rasterize(img, w, h, background), factor: w / imageFile.width })
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      })
    return () => {
      cancelled = true
    }
  }, [imageFile, background])

  // 2) 효과 파라미터/시드가 바뀌면 프레임 재생성 (fps는 재생에만 영향)
  const { frameCount, strength, scale, blurRatio } = effect
  useEffect(() => {
    if (!src || !enabled) return
    const ctrl = new AbortController()
    const timer = setTimeout(() => {
      setIsRendering(true)
      setError(null)
      runFrameJob(
        src.data,
        {
          frameCount,
          strength: strength * src.factor,
          scale: scale * src.factor,
          blurRatio,
        },
        seed,
        { signal: ctrl.signal },
      )
        .then((res) => {
          if ('frames' in res) setFrames(res.frames)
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
  }, [src, enabled, frameCount, strength, scale, blurRatio, seed])

  // 3) 캔버스 재생
  const fps = effect.fps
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
    const id = setInterval(draw, 1000 / fps)
    return () => clearInterval(id)
  }, [canvasRef, frames, fps, enabled])

  return {
    isRendering,
    error,
    size: src ? { w: src.data.width, h: src.data.height } : null,
  }
}
