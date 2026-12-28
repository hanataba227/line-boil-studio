/**
 * 프리셋 썸네일용 원본 조각
 *
 * 이미지 전체를 썸네일 크기로 줄이면 변위(px)도 같이 줄어 떨림이 보이지 않는다.
 * 그래서 선이 가장 많은 정사각형 영역만 잘라 쓴다. 자르는 크기는 그림 크기에 비례해서
 * (짧은 변 540px 그림에서 112px) 그림이 커도 조각에 담기는 모양과 떨림이 같다.
 */

import { sizeRatio } from './spec'

/** 썸네일 한 변(px) — 카드에는 절반 크기(56 CSS px)로 표시해 고밀도 화면에서 1:1 */
export const THUMB_PX = 112

/** 영역 분석용 축소 이미지의 긴 변 */
const ANALYSIS_PX = 160

/**
 * 밝기 배열에서 win×win 창 중 경계(밝기 변화)가 가장 많은 위치.
 * 같은 점수면 가운데에 가까운 쪽을 고른다.
 */
export function detailWindow(gray: ArrayLike<number>, w: number, h: number, win: number): { x: number; y: number } {
  const ww = Math.min(win, w)
  const wh = Math.min(win, h)
  // 가로·세로 밝기 차이의 합 → 적분 영상
  const W = w + 1
  const sum = new Float64Array(W * (h + 1))
  for (let y = 0; y < h; y++) {
    let row = 0
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const g = (x + 1 < w ? Math.abs(gray[i + 1] - gray[i]) : 0) + (y + 1 < h ? Math.abs(gray[i + w] - gray[i]) : 0)
      row += g
      sum[(y + 1) * W + x + 1] = sum[y * W + x + 1] + row
    }
  }
  const area = (x: number, y: number) =>
    sum[(y + wh) * W + x + ww] - sum[y * W + x + ww] - sum[(y + wh) * W + x] + sum[y * W + x]

  const cx = (w - ww) / 2
  const cy = (h - wh) / 2
  let best = { x: Math.round(cx), y: Math.round(cy) }
  let bestScore = area(best.x, best.y)
  let bestDist = 0
  const step = Math.max(1, Math.floor(Math.min(ww, wh) / 8))
  for (let y = 0; y <= h - wh; y += step) {
    for (let x = 0; x <= w - ww; x += step) {
      const s = area(x, y)
      const d = (x - cx) ** 2 + (y - cy) ** 2
      if (s > bestScore + 1e-9 || (Math.abs(s - bestScore) <= 1e-9 && d < bestDist)) {
        best = { x, y }
        bestScore = s
        bestDist = d
      }
    }
  }
  return best
}

function context(w: number, h: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas 2D 컨텍스트를 가져올 수 없습니다.')
  return ctx
}

export interface ThumbSource {
  /** THUMB_PX 정사각형 */
  data: ImageData
  origW: number
  origH: number
  /** 잘라 낸 조각의 한 변(원본 px) */
  side: number
}

/** 원본에서 잘라 낼 조각의 한 변(px) */
export function thumbSide(origW: number, origH: number): number {
  return Math.max(1, Math.min(Math.round(THUMB_PX * sizeRatio(origW, origH)), origW, origH))
}

/** 원본에서 선이 가장 많은 정사각형 조각을 흰 바탕의 THUMB_PX 크기로 만들어 반환 */
export function thumbnailSource(image: HTMLImageElement): ThumbSource {
  const iw = image.naturalWidth
  const ih = image.naturalHeight
  const side = thumbSide(iw, ih)

  // 1) 축소본에서 위치 찾기
  const k = Math.min(1, ANALYSIS_PX / Math.max(iw, ih))
  const aw = Math.max(1, Math.round(iw * k))
  const ah = Math.max(1, Math.round(ih * k))
  const a = context(aw, ah)
  a.fillStyle = 'white'
  a.fillRect(0, 0, aw, ah)
  a.drawImage(image, 0, 0, aw, ah)
  const d = a.getImageData(0, 0, aw, ah).data
  const gray = new Float32Array(aw * ah)
  for (let i = 0; i < gray.length; i++) gray[i] = 0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2]
  const pos = detailWindow(gray, aw, ah, Math.max(1, Math.round(side * k)))

  // 2) 조각 자르기 (큰 그림은 몇 배로 줄어들므로 고품질 축소)
  const sx = Math.min(iw - side, Math.round(pos.x / k))
  const sy = Math.min(ih - side, Math.round(pos.y / k))
  const c = context(THUMB_PX, THUMB_PX)
  c.fillStyle = 'white'
  c.fillRect(0, 0, THUMB_PX, THUMB_PX)
  c.imageSmoothingQuality = 'high'
  c.drawImage(image, sx, sy, side, side, 0, 0, THUMB_PX, THUMB_PX)
  return { data: c.getImageData(0, 0, THUMB_PX, THUMB_PX), origW: iw, origH: ih, side }
}
