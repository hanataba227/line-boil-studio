/**
 * 고정 브러시의 마스크 — 원본 그림 좌표의 한 채널 8비트 (0 떨림 ~ 255 고정)
 *
 * 255인 칸이 칠한 모양이고, 그 바깥은 모양까지의 거리로 번진다. 겹쳐 칠해도 경계가 가팔라지지 않고,
 * 지우면 지운 모양에 맞춰 다시 번져 옆에 칠한 곳은 그대로다.
 */

import type { Plane } from './linemap'
import { sizeSide } from './spec'

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

const MAX_AREA = 1 << 20
const MAX_LONG = 2048
/** 칠한 곳 바깥으로 번지는 폭 (그림의 짧은 변에 대한 비율) */
const FEATHER = 0.03
/** 칠한 칸 */
export const HELD = 255

export function newHold(imgW: number, imgH: number): Plane {
  const k = Math.min(1, Math.sqrt(MAX_AREA / (imgW * imgH)), MAX_LONG / Math.max(imgW, imgH))
  const w = Math.max(1, Math.round(imgW * k))
  const h = Math.max(1, Math.round(imgH * k))
  return { data: new Uint8Array(w * h), w, h }
}

/**
 * 선분 하나를 칠하거나 지운다. 좌표와 붓 반지름은 원본 그림 px.
 * @returns 바뀐 네모 (마스크 칸) — GlBoilRenderer.setHold에 넘기면 그만큼만 올린다
 */
export function stamp(
  hold: Plane,
  imgW: number,
  imgH: number,
  from: { x: number; y: number },
  to: { x: number; y: number },
  radius: number,
  erase = false,
): Rect {
  const { data, w, h } = hold
  // 아주 긴 그림은 칸 수를 반올림한 만큼 가로와 세로의 배율이 다르다
  const kx = w / imgW
  const ky = h / imgH
  const ax = from.x * kx
  const ay = from.y * ky
  const vx = to.x * kx - ax
  const vy = to.y * ky - ay
  const len2 = vx * vx + vy * vy
  const k = Math.sqrt(kx * ky)
  // 아무리 작아도 한 칸은 닿는다
  const r = Math.max(0.75, radius * k)
  const feather = featherOf(hold, imgW, imgH)
  // 붓이 그림에 닿지 않았다
  if (Math.max(ax, ax + vx) < -r || Math.min(ax, ax + vx) > w + r || Math.max(ay, ay + vy) < -r || Math.min(ay, ay + vy) > h + r)
    return { x: 0, y: 0, w: 0, h: 0 }
  const reach = erase ? r : r + feather
  const x0 = Math.max(0, Math.floor(Math.min(ax, ax + vx) - reach))
  const x1 = Math.min(w - 1, Math.ceil(Math.max(ax, ax + vx) + reach))
  const y0 = Math.max(0, Math.floor(Math.min(ay, ay + vy) - reach))
  const y1 = Math.min(h - 1, Math.ceil(Math.max(ay, ay + vy) + reach))
  /** 지운 칸들을 두르는 네모 */
  let left = w
  let right = -1
  let top = h
  let bottom = -1
  for (let y = y0; y <= y1; y++) {
    const py = y + 0.5 - ay
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5 - ax
      const t = len2 > 0 ? Math.min(1, Math.max(0, (px * vx + py * vy) / len2)) : 0
      const dist = Math.hypot(px - vx * t, py - vy * t)
      const o = y * w + x
      if (!erase) {
        if (dist < reach) data[o] = Math.max(data[o], dist <= r ? HELD : around(dist - r, feather))
      } else if (dist <= r && data[o] === HELD) {
        data[o] = HELD - 1
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
      }
    }
  }
  if (!erase) return { x: x0, y: y0, w: Math.max(0, x1 - x0 + 1), h: Math.max(0, y1 - y0 + 1) }
  if (right < 0) return { x: 0, y: 0, w: 0, h: 0 }
  const n = Math.ceil(feather)
  const x = Math.max(0, left - n)
  const y = Math.max(0, top - n)
  const rect = { x, y, w: Math.min(w, right + n + 1) - x, h: Math.min(h, bottom + n + 1) - y }
  fade(hold, rect, feather)
  return rect
}

/** 번지는 폭 (마스크 칸) */
const featherOf = ({ w, h }: Plane, imgW: number, imgH: number) =>
  Math.max(1, FEATHER * sizeSide(imgW, imgH) * Math.sqrt((w / imgW) * (h / imgH)))

/** 칠한 곳에서 dist칸 떨어진 자리의 값 */
const around = (dist: number, feather: number) =>
  Math.min(HELD - 1, Math.max(0, Math.round(HELD * (1 - dist / feather))))

/** 네모 안의 번진 값을 아직 칠해져 있는 칸까지의 거리로 다시 정한다 */
function fade({ data, w, h }: Plane, rect: Rect, feather: number): void {
  const n = Math.ceil(feather)
  const FAR = n + 1
  const x0 = Math.max(0, rect.x - n)
  const cols = Math.min(w, rect.x + rect.w + n) - x0
  /** 같은 세로줄에서 가장 가까운 칠한 칸까지 */
  const up = new Uint16Array(cols * rect.h)
  for (let c = 0; c < cols; c++) {
    const at = (y: number) => data[y * w + x0 + c] === HELD
    let d = FAR
    for (let y = Math.max(0, rect.y - n); y < rect.y + rect.h; y++) {
      d = at(y) ? 0 : Math.min(FAR, d + 1)
      if (y >= rect.y) up[(y - rect.y) * cols + c] = d
    }
    d = FAR
    for (let y = Math.min(h, rect.y + rect.h + n) - 1; y >= rect.y; y--) {
      d = at(y) ? 0 : Math.min(FAR, d + 1)
      if (y < rect.y + rect.h) up[(y - rect.y) * cols + c] = Math.min(up[(y - rect.y) * cols + c], d)
    }
  }
  /** 왼쪽부터 센, 위아래로 칠한 칸이 가까이 있는 세로줄의 수. 먼 곳은 재지 않고 넘어간다 */
  const near = new Uint16Array(cols + 1)
  for (let y = 0; y < rect.h; y++) {
    for (let c = 0; c < cols; c++) near[c + 1] = near[c] + Number(up[y * cols + c] < FAR)
    for (let x = 0; x < rect.w; x++) {
      const o = (rect.y + y) * w + rect.x + x
      if (data[o] === 0 || data[o] === HELD) continue
      const c = rect.x + x - x0
      if (near[Math.min(cols, c + n + 1)] === near[Math.max(0, c - n)]) {
        data[o] = 0
        continue
      }
      let best = FAR * FAR
      for (let dx = 0; dx <= n && dx * dx < best; dx++) {
        const l = c - dx >= 0 ? up[y * cols + c - dx] : FAR
        const r = c + dx < cols ? up[y * cols + c + dx] : FAR
        const d = Math.min(l, r)
        best = Math.min(best, dx * dx + d * d)
      }
      // 칸의 한가운데끼리 잰 거리라 반 칸을 뺀다
      data[o] = Math.min(data[o], around(Math.sqrt(best) - 0.5, feather))
    }
  }
}

/** 칠한 칸과 칠하지 않은 칸을 바꾼다. 두 번 하면 처음 모양이다 */
export function invertHold(hold: Plane, imgW: number, imgH: number): void {
  const { data, w, h } = hold
  for (let i = 0; i < data.length; i++) data[i] = data[i] === HELD ? HELD - 1 : HELD
  fade(hold, { x: 0, y: 0, w, h }, featherOf(hold, imgW, imgH))
}

export interface HoldStats {
  /** 칠한 곳이 없다. 렌더에 넘기지 않는다 */
  empty: boolean
  /** 칠한 넓이(%). 조금이라도 칠했으면 1–99 */
  percent: number
  /** 전부 칠해서 움직이는 곳이 없다 */
  full: boolean
}

export function holdStats({ data }: Plane): HoldStats {
  let held = 0
  let free = 0
  for (const v of data) {
    if (v === HELD) held++
    if (v < 128) free++
  }
  return {
    empty: !held,
    percent: held ? Math.min(99, Math.max(1, Math.round((held / data.length) * 100))) : 0,
    full: free < data.length * 0.0002,
  }
}
