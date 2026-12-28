/**
 * 실시간 미리보기
 *
 * - GPU(WebGL2) 경로 (A6): Worker는 작은 노이즈 필드만 만들고, 변위는 셰이더가 매 프레임 계산.
 *   변형 강도·선만 떨기·민감도는 uniform이라 슬라이더를 움직이는 즉시 반영된다.
 *   블러·규모에 따른 강도 보정은 노이즈 필드와, 그림 크기에 따른 배율은 원본과 짝이라
 *   각각 새 필드·새 원본이 준비될 때 함께 바꾼다.
 * - CPU 경로 (폴백): Worker가 축소 해상도 프레임을 통째로 만들어 캔버스에 재생.
 *
 * 두 경로 모두 최종 출력과 같은 RenderSpec 규칙을 써서 같은 시드면 같은 모양이다.
 * maxPx를 키우면(B4 확대) 같은 패턴을 더 높은 해상도로 본다.
 */

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { CalcVersion, ImageFile, ProcessingParams } from '../types'
import { PREVIEW_MAX_PX, frameKey, noiseKey } from '../constants/presets'
import { loadImage, rasterize } from '../engine/image'
import { isAbortError, renderNoiseFields, renderPreviewFrames } from '../engine/frame-client'
import { buildSpec, noiseGain, sizeGain } from '../engine/spec'
import { canvasFill, canvasKey, previewPlacement } from '../engine/canvas'
import { GlBoilRenderer } from '../engine/webgl'

const DEBOUNCE_MS = 180
const GPU_DEBOUNCE_MS = 40
/** CPU 폴백은 프레임을 통째로 메모리에 들고 있어 확대 해상도를 낮게 제한 */
const CPU_MAX_PX = 1024

export interface LivePreviewState {
  isRendering: boolean
  error: string | null
  /** GPU 경로 사용 중 */
  gpu: boolean
}

export function useLivePreview(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  imageFile: ImageFile | null,
  params: ProcessingParams,
  seed: number,
  playing = true,
  maxPx = PREVIEW_MAX_PX,
): LivePreviewState {
  const [src, setSrc] = useState<{ data: ImageData; factor: number; origW: number; origH: number } | null>(null)
  const [frames, setFrames] = useState<ImageData[]>([])
  const [isRendering, setIsRendering] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // GPU 렌더러: 캔버스 하나에 컨텍스트 종류는 하나뿐이라 마운트 때 한 번 결정한다
  const [gl, setGl] = useState<GlBoilRenderer | null>(null)
  const [glDecided, setGlDecided] = useState(false)
  useLayoutEffect(() => {
    let r: GlBoilRenderer | null = null
    try {
      r = GlBoilRenderer.create(canvasRef.current)
    } catch {
      r = null
    }
    setGl(r)
    setGlDecided(true)
    return () => r?.dispose()
  }, [canvasRef])

  const canvas = canvasKey(params)
  const limit = gl ? Math.min(maxPx, gl.maxSize) : Math.min(maxPx, CPU_MAX_PX)

  // 1) 이미지/배경/여백/비율/해상도가 바뀌면 축소 원본 준비
  useEffect(() => {
    setFrames([])
    setSrc(null)
    if (!imageFile) return
    let cancelled = false
    loadImage(imageFile.dataUrl)
      .then((img) => {
        if (cancelled) return
        const place = previewPlacement(imageFile.width, imageFile.height, params, limit)
        setSrc({
          data: rasterize(img, place, canvasFill(params)),
          factor: place.factor,
          origW: imageFile.width,
          origH: imageFile.height,
        })
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      })
    return () => {
      cancelled = true
    }
    // params 중 캔버스에 영향을 주는 값은 canvas 키로 비교한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageFile, canvas, limit])

  const { strength, lineOnly, lineSensitivity, fps } = params
  const noise = noiseKey(params)
  const frame = frameKey(params)

  // ── GPU 경로 ──────────────────────────────────────────────
  const [glVersion, setGlVersion] = useState(0)
  /** 지금 올라가 있는 노이즈 필드의 계산 방식과 강도 보정 */
  const field = useRef<{ calc: CalcVersion; gain: number }>({ calc: 1, gain: 1 })

  useEffect(() => {
    if (!gl || !src) return
    gl.setSource(src.data)
    setGlVersion((v) => v + 1)
  }, [gl, src])

  // 노이즈 필드는 모양(시드·프레임 수·규모·블러·방식·여백)이 바뀔 때만 다시 만든다
  useEffect(() => {
    if (!gl || !imageFile) return
    const ctrl = new AbortController()
    const spec = buildSpec(params, imageFile.width, imageFile.height, 1)
    const next = { calc: params.calc, gain: noiseGain(params) }
    const timer = setTimeout(() => {
      setIsRendering(true)
      setError(null)
      renderNoiseFields(spec, seed, { signal: ctrl.signal })
        .then(({ fields, w, h }) => {
          gl.setFields(fields, w, h)
          field.current = next
          setGlVersion((v) => v + 1)
          setIsRendering(false)
        })
        .catch((err: unknown) => {
          if (isAbortError(err)) return
          setError(err instanceof Error ? err.message : String(err))
          setIsRendering(false)
        })
    }, GPU_DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, imageFile, noise, canvas, seed])

  const frameIdx = useRef(0)
  useEffect(() => {
    if (!gl || !src || !gl.ready) return
    const draw = (advance: boolean) => {
      const { calc, gain } = field.current
      if (advance) frameIdx.current = (frameIdx.current + 1) % gl.frameCount
      gl.draw(frameIdx.current % gl.frameCount, {
        strength: strength * gain * sizeGain(calc, src.origW, src.origH) * src.factor,
        lineOnly,
        lineThreshold: 1 - lineSensitivity,
      })
    }
    draw(false)
    if (!playing) return
    const id = setInterval(() => draw(true), 1000 / fps)
    return () => clearInterval(id)
  }, [gl, src, glVersion, strength, lineOnly, lineSensitivity, fps, playing])

  // ── CPU 경로 (WebGL2 미지원) ──────────────────────────────
  const cpu = glDecided && !gl

  useEffect(() => {
    if (!cpu || !src || !imageFile) return
    const ctrl = new AbortController()
    const spec = buildSpec(params, imageFile.width, imageFile.height, src.factor)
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
  }, [cpu, src, imageFile, frame, canvas, seed])

  useEffect(() => {
    const el = canvasRef.current
    if (!cpu || !el || frames.length === 0) return
    const { width, height } = frames[0]
    el.width = width
    el.height = height
    const ctx = el.getContext('2d')
    if (!ctx) return
    const draw = () => {
      frameIdx.current = (frameIdx.current + 1) % frames.length
      ctx.putImageData(frames[frameIdx.current], 0, 0)
    }
    draw()
    if (!playing) return
    const id = setInterval(draw, 1000 / fps)
    return () => clearInterval(id)
  }, [cpu, canvasRef, frames, fps, playing])

  return { isRendering, error, gpu: !!gl }
}
