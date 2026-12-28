/** 칠하는 창의 배치: 판을 화면에 맞추고 확대·이동한다. 길이는 모두 화면 px */

import type { CanvasLayout } from '../../engine/canvas'
import type { Point } from '../../state/hold-mask'

export interface View {
  zoom: number
  /** 가운데에서 옮긴 거리 */
  x: number
  y: number
}
export interface Size {
  w: number
  h: number
}
export const FIT: View = { zoom: 1, x: 0, y: 0 }

/** 그림과 화면 끝 사이 */
const MARGIN = 12
const ZOOM_STEP = 2.5
const MAX_ZOOM = 8
/** 이보다 작은 확대는 맞춘 것으로 본다 */
const NEAR_FIT = 1.01

const between = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))

export const isZoomed = (v: View) => v.zoom > NEAR_FIT

/** 확대하지 않았을 때 판의 크기와 확대 한계 */
export function fitPlate({ boxW, boxH }: CanvasLayout, box: Size) {
  const ratio = boxW / boxH
  const room = { w: Math.max(1, box.w - 2 * MARGIN), h: Math.max(1, box.h - 2 * MARGIN) }
  const w = Math.min(room.w, room.h * ratio)
  const h = w / ratio
  // 아주 길거나 넓은 그림은 짧은 쪽이 화면에 찰 때까지 키운다
  const step = Math.max(ZOOM_STEP, room.w / w, room.h / h)
  return { w, h, step, max: Math.max(MAX_ZOOM, 3 * step) }
}

/** 화면에 놓인 판의 자리. scale은 화면 px ÷ 원본 px */
export function placePlate(plate: CanvasLayout, box: Size, view: View) {
  const fit = fitPlate(plate, box)
  const w = fit.w * view.zoom
  const h = fit.h * view.zoom
  return { left: (box.w - w) / 2 + view.x, top: (box.h - h) / 2 + view.y, w, h, scale: w / plate.boxW }
}

/** 판이 화면 밖으로 나가지 않는 범위로 */
export function clampView(plate: CanvasLayout, box: Size, v: View): View {
  const fit = fitPlate(plate, box)
  const zoom = between(v.zoom, 1, fit.max)
  if (!isZoomed({ ...v, zoom })) return FIT
  const mx = Math.max(0, (fit.w * zoom - box.w) / 2 + 2 * MARGIN)
  const my = Math.max(0, (fit.h * zoom - box.h) / 2 + 2 * MARGIN)
  return { zoom, x: between(v.x, -mx, mx), y: between(v.y, -my, my) }
}

/** from에 있던 곳이 to에 오도록 확대한다 (두 손가락, 휠) */
export function zoomView(plate: CanvasLayout, box: Size, v: View, zoom: number, from: Point, to: Point = from): View {
  const z = between(zoom, 1, fitPlate(plate, box).max)
  const move = (f: number, t: number, len: number, pan: number) => t - len / 2 - ((f - len / 2 - pan) * z) / v.zoom
  return clampView(plate, box, { zoom: z, x: move(from.x, to.x, box.w, v.x), y: move(from.y, to.y, box.h, v.y) })
}

/** 원본 그림의 한 점을 가운데에 두고 크게 본다 (확대 버튼) */
export function focusView(plate: CanvasLayout, box: Size, at: Point): View {
  const { w, h, step } = fitPlate(plate, box)
  return clampView(plate, box, {
    zoom: step,
    x: -((at.x + plate.x) / plate.boxW - 0.5) * w * step,
    y: -((at.y + plate.y) / plate.boxH - 0.5) * h * step,
  })
}
