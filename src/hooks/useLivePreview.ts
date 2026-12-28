/**
 * 실시간 미리보기
 *
 * - GPU(WebGL2) 경로: Worker는 작은 노이즈 필드만 만들고, 변위는 셰이더가 매 프레임 계산.
 *   변형 강도·선만 떨기·민감도는 uniform이라 슬라이더를 움직이는 즉시 반영된다.
 *   블러·규모에 따른 강도 보정은 노이즈 필드와, 그림 크기에 따른 배율은 원본과 짝이라
 *   각각 새 필드·새 원본이 준비될 때 함께 바꾼다.
 * - CPU 경로 (폴백): Worker가 축소 해상도 프레임을 통째로 만들어 캔버스에 재생.
 *
 * 두 경로 모두 최종 출력과 같은 RenderSpec 규칙을 써서 같은 시드면 같은 모양이다.
 * 확대하면 같은 무늬를 더 높은 해상도로 본다.
 * 무늬만 새로 뽑으면 선이 원본 자리로 돌아갔다가 새 무늬로 살아난다 (GPU 경로만).
 * 그림을 바꾸면 새 그림이 준비될 때까지 이전 그림을 그대로 보여 준다 (화면이 비거나 흔들리지 않게).
 * 선 지도가 필요한데 아직 없으면 새 그림을 멈춘 채 먼저 보여 주고, 지도가 오면 살아난다.
 * 떨지 않을 곳을 칠하는 동안에는 바뀐 네모만 GPU에 올려 바로 다시 그린다.
 */

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { CalcVersion, ImageFile, LineVersion, ProcessingParams } from '../types'
import { PREVIEW_PX, frameKey, needsLineMap, noiseKey } from '../constants/presets'
import { loadImage, rasterize } from '../engine/image'
import { isAbortError, renderNoiseFields, renderPreviewFrames } from '../engine/frame-client'
import { buildSpec, edgeWidth, noiseGain, sizeGain, sizeSide, withMaps } from '../engine/spec'
import { canvasFill, canvasKey, previewPlacement, type Placement } from '../engine/canvas'
import { GlBoilRenderer } from '../engine/webgl'
import type { HoldMask } from '../state/hold-mask'
import { reducedMotion } from '../utils/motion'
import { useHoldVersion } from './useHoldVersion'
import { useLineMap } from './useLineMap'

const DEBOUNCE_MS = 180
const GPU_DEBOUNCE_MS = 40
const REVIVE_MS = 400

/** 새 무늬가 나온 뒤 지난 시간 → 세기에 곱하는 값. 고른 세기(1)를 넘지 않는다 */
export function reviveScale(ms: number): number {
  const t = Math.min(1, Math.max(0, ms / REVIVE_MS))
  return t * t * (3 - 2 * t)
}

export interface LivePreviewOptions {
  playing?: boolean
  zoomed?: boolean
  /** 이 그림에 칠해 둔 떨지 않을 곳 */
  hold?: HoldMask
  /** 캔버스에 새 프레임을 그릴 때마다 (작은 미리보기가 같은 그림을 베껴 쓴다) */
  onDraw?: () => void
}

/** 보여 줄 수 없으면 이유를, 아니면 null을 돌려준다 */
export function useLivePreview(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  imageFile: ImageFile,
  params: ProcessingParams,
  seed: number,
  { playing = true, zoomed = false, hold, onDraw }: LivePreviewOptions = {},
): string | null {
  const drawn = useRef(onDraw)
  drawn.current = onDraw
  const [src, setSrc] = useState<{
    data: ImageData
    place: Placement
    origW: number
    origH: number
    /** 어느 그림과 캔버스로 준비했는가 */
    image: ImageFile
    canvas: string
  } | null>(null)
  const [frames, setFrames] = useState<ImageData[]>([])
  /** 그림을 여는 오류와 떨림을 계산하는 오류는 따로 생기고 따로 풀린다 */
  const [loadError, setLoadError] = useState<string | null>(null)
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
  const px = zoomed ? 'zoom' : 'fit'
  const limit = gl ? Math.min(PREVIEW_PX.gpu[px], gl.maxSize) : PREVIEW_PX.cpu[px]

  // 1) 이미지/배경/여백/비율/해상도가 바뀌면 축소 원본 준비
  useEffect(() => {
    if (!glDecided) return
    let cancelled = false
    loadImage(imageFile.dataUrl)
      .then((img) => {
        if (cancelled) return
        const place = previewPlacement(imageFile.width, imageFile.height, params, limit)
        setSrc({
          data: rasterize(img, place, canvasFill(params)),
          place,
          origW: imageFile.width,
          origH: imageFile.height,
          image: imageFile,
          canvas,
        })
        setLoadError(null)
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : String(err))
      })
    return () => {
      cancelled = true
    }
    // params 중 캔버스에 영향을 주는 값은 canvas 키로 비교한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageFile, canvas, limit, glDecided])

  const { strength, lineOnly, lineVer, lineSensitivity, fps } = params
  const needsLines = needsLineMap(params)
  const { lines, error: linesError } = useLineMap(imageFile, params)
  const noise = noiseKey(params)
  const frame = frameKey(params)

  // ── GPU 경로 ──────────────────────────────────────────────
  const [glVersion, setGlVersion] = useState(0)
  /** 지금 올라가 있는 노이즈 필드의 계산 방식과 강도 보정, 어느 그림과 설정으로 만들었는가 */
  const field = useRef<{ calc: CalcVersion; gain: number; image?: ImageFile; key?: string; seed?: number }>({ calc: 1, gain: 1 })

  // ── 새 무늬가 살아나는 연출 ──
  const fieldKey = `${noise}|${canvas}`
  /** 무늬(시드)를 뺀, 화면에 보이는 모든 것 */
  const look = [fieldKey, strength, lineOnly, lineVer, lineSensitivity, fps].join('|')
  const want = useRef({ image: imageFile, canvas, fieldKey, look, seed })
  want.current = { image: imageFile, canvas, fieldKey, look, seed }
  /** 그림과 필드가 모두 설정과 맞았을 때 마지막으로 보여 준 것 */
  const shown = useRef<{ image: ImageFile; look: string; seed: number } | null>(null)
  /** 연출을 시작한 시각. 연출 중이 아니면 null */
  const revive = useRef<number | null>(null)
  // 멈추거나 떨림, 세기, 그림을 바꾸면 바로 고른 세기로 그린다. 무늬만 또 바뀌면 이어 간다
  useLayoutEffect(() => {
    revive.current = null
  }, [imageFile, look, playing])

  useEffect(() => {
    if (!gl || !src) return
    gl.setSource(src.data)
    setGlVersion((v) => v + 1)
  }, [gl, src])

  // 노이즈 필드는 모양(시드·프레임 수·규모·블러·방식·여백)이 바뀔 때만 다시 만든다
  useEffect(() => {
    if (!gl) return
    const ctrl = new AbortController()
    const spec = buildSpec(params, imageFile.width, imageFile.height, 1)
    const next = { calc: params.calc, gain: noiseGain(params), image: imageFile, key: fieldKey, seed }
    const timer = setTimeout(() => {
      setError(null)
      renderNoiseFields(spec, seed, { signal: ctrl.signal })
        .then(({ fields, w, h }) => {
          gl.setFields(fields, w, h)
          field.current = next
          setGlVersion((v) => v + 1)
        })
        .catch((err: unknown) => {
          if (isAbortError(err)) return
          setError(err instanceof Error ? err.message : String(err))
        })
    }, GPU_DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, imageFile, noise, canvas, seed])

  /** GPU에 올라가 있는 선 지도가 어느 그림의 것인가. 새 그림이 준비될 때까지 전의 것을 둔다 */
  const linesOn = useRef<ImageFile | null>(null)
  useEffect(() => {
    if (!gl || !src || lines?.image !== src.image) return
    gl.setLines(lines.map)
    linesOn.current = lines.image
    setGlVersion((v) => v + 1)
  }, [gl, src, lines])

  // 칠한 곳은 재생 타이머를 건드리지 않고 바로 다시 그린다 (칠하는 동안 떨림이 멈춰 보이지 않게)
  const redraw = useRef<() => void>(() => {})
  useEffect(() => {
    if (!gl || !src || !hold || hold.image !== src.image) return
    const upload = () => gl.setHold(hold.stats.empty ? null : hold.plane)
    upload()
    let raf = 0
    const off = hold.subscribe((rect) => {
      if (rect) gl.setHold(hold.plane, rect)
      else upload()
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => redraw.current())
    })
    return () => {
      off()
      cancelAnimationFrame(raf)
    }
  }, [gl, src, hold])

  const frameIdx = useRef(0)
  /** 마지막으로 움직여 보여 준 그림과 그때 선을 찾은 방식 */
  const moved = useRef<{ image: ImageFile; lineOnly: boolean; lineVer: LineVersion } | null>(null)
  /** 선 지도를 기다리느라 멈춰 있는 그림 */
  const waiting = useRef<ImageFile | null>(null)
  useEffect(() => {
    if (!gl || !src || !gl.ready) return
    const now = want.current
    const linesReady = !needsLines || linesOn.current === src.image
    if (linesReady) {
      if (waiting.current === src.image && playing && !reducedMotion()) revive.current = performance.now()
      waiting.current = null
      moved.current = { image: src.image, lineOnly, lineVer }
    } else if (moved.current?.image !== src.image) waiting.current = src.image
    // 지도를 기다리는 동안: 움직이던 그림은 전에 하던 대로, 처음 보는 그림은 멈춘 채
    const line = moved.current?.image === src.image ? moved.current : null
    const f = field.current
    if (linesReady && src.image === now.image && src.canvas === now.canvas && f.image === now.image && f.key === now.fieldKey && f.seed === now.seed) {
      const last = shown.current
      const onlySeed = last?.image === now.image && last.look === now.look && last.seed !== now.seed
      if (onlySeed && playing && revive.current === null && !reducedMotion()) revive.current = performance.now()
      shown.current = { image: now.image, look: now.look, seed: now.seed }
    }

    const draw = (advance: boolean) => {
      const { calc, gain } = field.current
      const scale = revive.current === null ? 1 : reviveScale(performance.now() - revive.current)
      if (advance) frameIdx.current = (frameIdx.current + 1) % gl.frameCount
      const { factor } = src.place
      const side = sizeSide(src.origW, src.origH) * factor
      gl.draw(frameIdx.current % gl.frameCount, {
        strength: line ? strength * gain * sizeGain(calc, src.origW, src.origH) * factor * scale : 0,
        lineOnly: line?.lineOnly ?? false,
        lineVer: line?.lineVer ?? lineVer,
        lineThreshold: 1 - lineSensitivity,
        side,
        edge: edgeWidth(calc, side),
        place: src.place,
      })
      drawn.current?.()
    }
    redraw.current = () => draw(false)
    draw(false)
    if (!playing) return
    const id = setInterval(() => draw(true), 1000 / fps)
    // 연출하는 동안만 화면 주사율로 다시 그린다
    let raf = 0
    const step = () => {
      if (revive.current !== null && performance.now() - revive.current >= REVIVE_MS) revive.current = null
      draw(false)
      if (revive.current !== null) raf = requestAnimationFrame(step)
    }
    if (revive.current !== null) raf = requestAnimationFrame(step)
    return () => {
      clearInterval(id)
      cancelAnimationFrame(raf)
    }
  }, [gl, src, glVersion, strength, needsLines, lineOnly, lineVer, lineSensitivity, fps, playing])

  // ── CPU 경로 (WebGL2 미지원) ──────────────────────────────
  const cpu = glDecided && !gl
  const holdVersion = useHoldVersion(cpu ? hold : null)
  /** 지금 재생하는 프레임이 어느 그림의 것인가 */
  const framesOf = useRef<ImageFile | null>(null)

  useEffect(() => {
    if (!cpu || !src || src.image !== imageFile) return
    const map = lines?.image === imageFile ? lines.map : null
    if (needsLines && !map) {
      // 처음 보는 그림은 멈춘 채 먼저 보여 준다
      if (framesOf.current !== imageFile) setFrames([src.data])
      framesOf.current = imageFile
      return
    }
    const ctrl = new AbortController()
    const timer = setTimeout(() => {
      setError(null)
      const spec = withMaps(buildSpec(params, imageFile.width, imageFile.height, src.place.factor), src.place, {
        lines: map,
        hold: hold?.image === imageFile ? hold.snapshot() : null,
      })
      renderPreviewFrames(src.data, spec, seed, { signal: ctrl.signal })
        .then((res) => {
          framesOf.current = imageFile
          setFrames(res)
        })
        .catch((err: unknown) => {
          if (isAbortError(err)) return
          setError(err instanceof Error ? err.message : String(err))
        })
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
    // params 전체가 아니라 프레임 모양에 영향을 주는 값만 의존
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cpu, src, imageFile, frame, canvas, seed, needsLines, lines, hold, holdVersion])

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
      drawn.current?.()
    }
    draw()
    if (!playing) return
    const id = setInterval(draw, 1000 / fps)
    return () => clearInterval(id)
  }, [cpu, canvasRef, frames, fps, playing])

  return loadError ?? linesError ?? error
}
