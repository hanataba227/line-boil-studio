/**
 * 최종 애니메이션 출력 (GIF / APNG)
 *
 * 1. 원본을 출력 크기로 래스터화
 * 2. Worker에서 프레임 생성 (APNG는 인코딩까지 Worker에서)
 * 3. GIF는 gif.js(자체 Worker)로 인코딩
 */

import GIF from 'gif.js'
import type { GIFResult, ImageFile, ProcessingParams } from '../types'
import { PARAM_LIMITS } from '../constants/presets'
import { calcOutputSize } from '../utils/dpi'
import { loadImage, rasterize } from './image'
import { AbortError, runFrameJob, type JobOptions } from './frame-client'

/** GIF 투명색 키 (마젠타) */
const GIF_KEY = { r: 255, g: 0, b: 255, hex: 0xff00ff }

export function validateParams(p: ProcessingParams): void {
  for (const key of Object.keys(PARAM_LIMITS) as (keyof typeof PARAM_LIMITS)[]) {
    const { min, max } = PARAM_LIMITS[key]
    const v = p[key]
    if (!(v >= min && v <= max)) {
      throw new Error(`${key}(${v})는 ${min}–${max} 범위여야 합니다.`)
    }
  }
}

/** yyyyMMdd_HHmmss */
function timestamp(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  )
}

/** 반투명 픽셀을 GIF 1비트 투명(키 컬러)으로 변환 */
function keyTransparency(frame: ImageData): void {
  const d = frame.data
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) {
      d[i] = GIF_KEY.r
      d[i + 1] = GIF_KEY.g
      d[i + 2] = GIF_KEY.b
    }
    d[i + 3] = 255
  }
}

function encodeGif(
  frames: ImageData[],
  w: number,
  h: number,
  params: ProcessingParams,
  opts: JobOptions,
): Promise<Blob> {
  const transparent = params.background === 'transparent'
  return new Promise((resolve, reject) => {
    if (opts.signal?.aborted) return reject(new AbortError())

    const gif = new GIF({
      workers: Math.min(4, Math.max(2, navigator.hardwareConcurrency || 2)),
      quality: 10,
      width: w,
      height: h,
      background: '#FFFFFF',
      transparent: transparent ? GIF_KEY.hex : null,
      workerScript: import.meta.env.BASE_URL + 'gif.worker.js',
    })

    const delay = Math.round(1000 / params.fps)
    for (const frame of frames) {
      if (transparent) keyTransparency(frame)
      // 투명 모드에서는 gif.js가 dispose=2(배경 복원)를 자동 적용한다
      gif.addFrame(frame, { delay })
    }

    const onAbort = () => {
      gif.abort()
      reject(new AbortError())
    }
    opts.signal?.addEventListener('abort', onAbort, { once: true })

    gif.on('progress', (p) => opts.onProgress?.(p))
    gif.on('finished', (blob) => {
      opts.signal?.removeEventListener('abort', onAbort)
      resolve(blob)
    })
    gif.render()
  })
}

export async function exportAnimation(
  img: ImageFile,
  params: ProcessingParams,
  seed: number,
  opts: JobOptions = {},
): Promise<GIFResult> {
  validateParams(params)
  const { w, h } = calcOutputSize(img.width, img.height, img.dpi, params.outputScale)

  const image = await loadImage(img.dataUrl)
  if (opts.signal?.aborted) throw new AbortError()
  const src = rasterize(image, w, h, params.background)

  // 원본 대비 실제 출력 배율 — 파라미터는 "원본 해상도 기준" 값이므로 같이 스케일
  const factor = w / img.width
  const effect = {
    frameCount: params.frameCount,
    strength: params.strength * factor,
    scale: params.scale * factor,
    blurRatio: params.blurRatio,
  }

  let blob: Blob
  if (params.outputFormat === 'APNG') {
    const res = await runFrameJob(src, effect, seed, {
      signal: opts.signal,
      apngFps: params.fps,
      onProgress: (p) => opts.onProgress?.(p * 0.8),
    })
    if (!('apng' in res)) throw new Error('APNG 인코딩 결과가 없습니다.')
    blob = new Blob([res.apng], { type: 'image/png' })
  } else {
    const res = await runFrameJob(src, effect, seed, {
      signal: opts.signal,
      onProgress: (p) => opts.onProgress?.(p * 0.5),
    })
    if (!('frames' in res)) throw new Error('프레임 생성 결과가 없습니다.')
    blob = await encodeGif(res.frames, w, h, params, {
      signal: opts.signal,
      onProgress: (p) => opts.onProgress?.(0.5 + p * 0.5),
    })
  }
  opts.onProgress?.(1)

  const ext = params.outputFormat === 'APNG' ? 'png' : 'gif'
  return {
    blob,
    objectUrl: URL.createObjectURL(blob),
    filename: `lineboil_${img.name}_${timestamp()}.${ext}`,
    format: params.outputFormat,
    width: w,
    height: h,
  }
}
