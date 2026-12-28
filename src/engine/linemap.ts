/**
 * 선 지도 (lineVer 2) — 그림마다 한 번 만들어 미리보기·비교·출력이 같이 쓴다
 *
 * 1. lineContrast: 가는 것(어두운 선, 밝은 선)과 진한 면의 테두리가 주위와 얼마나 다른가
 * 2. lineMap: 민감도로 선을 고르고, 칸마다 가장 가까운 선까지의 거리를 적는다
 *
 * - 원본 그림 좌표로 만든다. 비율·여백·자르기·바탕색·출력 크기가 바뀌어도 다시 만들지 않는다.
 * - 길이는 모두 "그림의 짧은 변"(sizeSide)에 대한 비율이라 떨림 세기(calc 2)와 같은 자를 쓴다.
 * - 8비트 정수 계산이라 같은 입력이면 어느 기기에서나 결과가 같다.
 */

import { sizeSide } from './spec'

/** 지도를 만들 때의 짧은 변(px). 더 크면 종이결까지 선으로 보고, 확대는 하지 않는다 */
const WORK_SIDE = 540
/** 아주 긴 그림 */
const MAX_PIXELS = 1.5e6
const MAX_LONG = 4096

/** 선으로 보는 가장 굵은 굵기의 절반 */
const LINE_RADIUS = 0.013
/** 진한 면의 테두리로 보는 폭 */
const RIM_WIDTH = 0.004
/** 이보다 짧은 덩어리(종이 얼룩, 스크린톤 점)는 선이 아니다 */
const MIN_LENGTH = 0.014
/** 옅은 선은 이만큼까지 멀리 있는 것으로 쳐서 덜 움직인다 */
const FAINT = 0.012
/** 거리 255가 뜻하는 길이. 가장 센 떨림에서도 이보다 먼 곳은 움직이지 않는다 */
export const MAP_RANGE = 0.08

/** 한 채널 8비트 지도. 원본 그림 전체를 덮는다 */
export interface Plane {
  data: Uint8Array
  w: number
  h: number
}

export interface LineContrast extends Plane {
  /** 지도 px로 나타낸 그림의 짧은 변 */
  side: number
}

/** data: 가장 가까운 선까지의 거리 (0–255 = 짧은 변의 0–MAP_RANGE) */
export interface LineMap extends Plane {
  /** 선을 하나도 찾지 못함 — 그림이 전혀 움직이지 않는다 */
  empty: boolean
}

/** 그림을 어떤 크기로 줄여 지도를 만들지 */
export function lineMapSize(imgW: number, imgH: number): { w: number; h: number; side: number } {
  const k = Math.min(1, WORK_SIDE / Math.min(imgW, imgH), Math.sqrt(MAX_PIXELS / (imgW * imgH)), MAX_LONG / Math.max(imgW, imgH))
  return {
    w: Math.max(1, Math.round(imgW * k)),
    h: Math.max(1, Math.round(imgH * k)),
    side: sizeSide(imgW, imgH) * k,
  }
}

// ── 창 최댓값·최솟값 (van Herk–Gil–Werman: 창 크기와 상관없이 픽셀당 비교 3번) ──

class Morph {
  private line: Uint8Array
  private fwd: Uint8Array
  private bwd: Uint8Array
  private a: Uint8Array
  private b: Uint8Array

  constructor(
    private w: number,
    private h: number,
    maxR: number,
  ) {
    const len = Math.max(w, h) + 4 * maxR + 2
    this.line = new Uint8Array(len)
    this.fwd = new Uint8Array(len)
    this.bwd = new Uint8Array(len)
    this.a = new Uint8Array(w * h)
    this.b = new Uint8Array(w * h)
  }

  /** 가로 방향. 그림 밖은 끝 값으로 채운다 */
  private rows(src: Uint8Array, out: Uint8Array, w: number, h: number, r: number, max: boolean): void {
    const { line, fwd, bwd } = this
    const k = 2 * r + 1
    const n = Math.ceil((w + 2 * r) / k) * k
    for (let y = 0; y < h; y++) {
      const f = y * w
      line.fill(src[f], 0, r)
      line.set(src.subarray(f, f + w), r)
      line.fill(src[f + w - 1], r + w, n)
      for (let s = 0; s < n; s += k) {
        const e = s + k
        let v = line[s]
        if (max) {
          for (let i = s; i < e; i++) fwd[i] = v = line[i] > v ? line[i] : v
          v = line[e - 1]
          for (let i = e - 1; i >= s; i--) bwd[i] = v = line[i] > v ? line[i] : v
        } else {
          for (let i = s; i < e; i++) fwd[i] = v = line[i] < v ? line[i] : v
          v = line[e - 1]
          for (let i = e - 1; i >= s; i--) bwd[i] = v = line[i] < v ? line[i] : v
        }
      }
      for (let x = 0; x < w; x++) {
        const p = bwd[x]
        const q = fwd[x + 2 * r]
        out[f + x] = p > q === max ? p : q
      }
    }
  }

  private transpose(src: Uint8Array, out: Uint8Array, w: number, h: number): void {
    const B = 16
    for (let y0 = 0; y0 < h; y0 += B)
      for (let x0 = 0; x0 < w; x0 += B) {
        const y1 = Math.min(h, y0 + B)
        const x1 = Math.min(w, x0 + B)
        for (let y = y0; y < y1; y++) for (let x = x0, o = x0 * h + y; x < x1; x++, o += h) out[o] = src[y * w + x]
      }
  }

  /** 정사각형 창의 최댓값(max) 또는 최솟값 */
  dilate(src: Uint8Array, r: number, max: boolean): Uint8Array {
    const { w, h, a, b } = this
    this.rows(src, a, w, h, r, max)
    this.transpose(a, b, w, h)
    this.rows(b, a, h, w, r, max)
    this.transpose(a, b, h, w)
    return b
  }

  /** 닫힘(max: 어두운 가는 것이 사라짐) 또는 열림(밝은 가는 것이 사라짐) */
  close(src: Uint8Array, r: number, max: boolean): Uint8Array {
    const { w, h, a, b } = this
    this.rows(src, a, w, h, r, max)
    this.transpose(a, b, w, h)
    this.rows(b, a, h, w, r, max)
    this.rows(a, b, h, w, r, !max)
    this.transpose(b, a, h, w)
    this.rows(a, b, w, h, r, !max)
    return b
  }
}

/** 3×3 (1 2 1) 흐림 */
function soften(src: Uint8Array, out: Uint8Array, w: number, h: number): void {
  for (let y = 0; y < h; y++) {
    const u = (y > 0 ? y - 1 : 0) * w
    const m = y * w
    const d = (y < h - 1 ? y + 1 : y) * w
    for (let x = 0; x < w; x++) {
      const l = x > 0 ? x - 1 : 0
      const r = x < w - 1 ? x + 1 : x
      out[m + x] =
        (src[u + l] + 2 * src[u + x] + src[u + r] + 2 * (src[m + l] + 2 * src[m + x] + src[m + r]) + src[d + l] + 2 * src[d + x] + src[d + r] + 8) >> 4
    }
  }
}

/**
 * 1단계: 선 대비 0–255
 * @param img  lineMapSize 크기로 줄인 그림 (바탕색 없이, 투명은 투명인 채로)
 * @param side lineMapSize의 side
 */
export function lineContrast(img: ImageData, side: number): LineContrast {
  const { data: s, width: w, height: h } = img
  const n = w * h
  const out = new Uint8Array(n)
  const raw = new Uint8Array(n)
  const ch = new Uint8Array(n)
  const r = Math.max(2, Math.round(LINE_RADIUS * side))
  const rim = Math.max(1, Math.round(RIM_WIDTH * side))
  const morph = new Morph(w, h, r)

  let alpha = false
  for (let i = 3; i < s.length && !alpha; i += 4) alpha = s[i] < 255
  // 투명한 곳은 흰 종이로 본다. 흰 선은 아래에서 알파로 찾는다
  let c: Uint8Array | Uint8ClampedArray = s
  if (alpha) {
    c = new Uint8Array(n * 4)
    for (let i = 0; i < c.length; i += 4) {
      const a = s[i + 3]
      const paper = 255 * (255 - a) + 127
      c[i] = (s[i] * a + paper) / 255
      c[i + 1] = (s[i + 1] * a + paper) / 255
      c[i + 2] = (s[i + 2] * a + paper) / 255
    }
  }

  const darkLines = () => {
    const q = morph.close(ch, r, true)
    for (let i = 0; i < n; i++) if (q[i] - ch[i] > out[i]) out[i] = q[i] - ch[i]
  }
  const lightLines = () => {
    const q = morph.close(ch, r, false)
    for (let i = 0; i < n; i++) if (ch[i] - q[i] > out[i]) out[i] = ch[i] - q[i]
  }
  /**
   * 어두운 곳(full까지 온전히, none부터 제외) 중 바로 옆에 0.15 넘게 밝은 곳이 있는 픽셀.
   * 굵은 글씨, 실루엣, 또렷한 색 면의 가장자리다. 창(r)보다 굵어도 겉이 움직이게 한다
   */
  const rims = (full: number, none: number) => {
    const q = morph.dilate(ch, rim, true)
    for (let i = 0; i < n; i++) {
      const l = ch[i]
      if (l >= none) continue
      const e = q[i] - l - 38
      const v = l <= full ? e : (e * (none - l)) / (none - full)
      if (v > out[i]) out[i] = v
    }
  }

  for (let i = 0, p = 0; i < n; i++, p += 4) raw[i] = Math.min(c[p], c[p + 1], c[p + 2])
  soften(raw, ch, w, h)
  darkLines()
  rims(150, 180)
  for (let i = 0, p = 0; i < n; i++, p += 4) raw[i] = Math.max(c[p], c[p + 1], c[p + 2])
  soften(raw, ch, w, h)
  lightLines()
  for (let i = 0, p = 0; i < n; i++, p += 4) raw[i] = (77 * c[p] + 150 * c[p + 1] + 29 * c[p + 2]) >> 8
  soften(raw, ch, w, h)
  lightLines()
  rims(89, 115)
  if (alpha) {
    for (let i = 0; i < n; i++) raw[i] = s[i * 4 + 3]
    soften(raw, ch, w, h)
    lightLines()
    // 투명 그림은 색과 상관없이 겉 테두리도 선이다
    for (let i = 0; i < n; i++) ch[i] = 255 - ch[i]
    rims(89, 115)
  }
  return { data: out, w, h, side }
}

// ── 2단계 ──

const ramp = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/**
 * lo를 넘는 칸을 이어진 덩어리로 묶고, 칸마다 그 덩어리가 선인 정도(0–1)를 돌려준다.
 * 가장 진한 곳이 T에 못 미치거나 짧은 덩어리는 0. 그래서 진한 선에 이어진 옅은 부분만 살아난다.
 */
function chooseLines({ data: s, w, h, side }: LineContrast, T: number, lo: number): (i: number) => number {
  const label = new Int32Array(w * h)
  /** 덩어리마다 [부모, x0, x1, y0, y1, 가장 진한 값] */
  let box = new Int32Array(6 * 1024)
  let count = 1
  const root = (l: number) => {
    while (box[l * 6] !== l) l = box[l * 6] = box[box[l * 6] * 6]
    return l
  }
  const grow = (l: number, x0: number, x1: number, y0: number, y1: number, m: number) => {
    const b = l * 6
    if (x0 < box[b + 1]) box[b + 1] = x0
    if (x1 > box[b + 2]) box[b + 2] = x1
    if (y0 < box[b + 3]) box[b + 3] = y0
    if (y1 > box[b + 4]) box[b + 4] = y1
    if (m > box[b + 5]) box[b + 5] = m
  }

  for (let y = 0; y < h; y++) {
    const row = y * w
    for (let x = 0; x < w; x++) {
      if (s[row + x] <= lo) continue
      const x0 = x
      let peak = 0
      for (; x < w && s[row + x] > lo; x++) if (s[row + x] > peak) peak = s[row + x]
      const x1 = x - 1
      // 윗줄(대각선 포함)에 닿은 덩어리와 합친다
      let l = 0
      if (y > 0)
        for (let q = Math.max(0, x0 - 1); q <= Math.min(w - 1, x1 + 1); q++) {
          const up = label[row - w + q]
          if (up === 0 || up === l) continue
          const a = root(up)
          if (l === 0) l = a
          else if (a !== l) {
            const keep = Math.min(a, l)
            const gone = Math.max(a, l)
            box[gone * 6] = keep
            const g = gone * 6
            grow(keep, box[g + 1], box[g + 2], box[g + 3], box[g + 4], box[g + 5])
            l = keep
          }
        }
      if (l === 0) {
        l = count++
        if (count * 6 > box.length) {
          const bigger = new Int32Array(box.length * 2)
          bigger.set(box)
          box = bigger
        }
        box.set([l, x0, x1, y, y, peak], l * 6)
      } else grow(l, x0, x1, y, y, peak)
      label.fill(l, row + x0, row + x)
    }
  }

  const amount = new Float32Array(count)
  for (let l = 1; l < count; l++) {
    const b = root(l) * 6
    const length = Math.max(box[b + 2] - box[b + 1], box[b + 4] - box[b + 3]) + 1
    amount[l] = length < MIN_LENGTH * side ? 0 : ramp(T * 0.9, T * 1.3, box[b + 5])
  }
  return (i) => amount[label[i]]
}

/** 2단계: 대비 + 민감도(0.1–0.9) → 거리 지도. 민감도를 바꾸면 여기만 다시 한다 */
export function lineMap(contrast: LineContrast, sensitivity: number): LineMap {
  const { data: s, w, h, side } = contrast
  const n = w * h
  const T = 0.5 * 10 ** (-1.05 * sensitivity) * 255
  const lo = 0.35 * T
  const lineness = chooseLines(contrast, T, lo)
  const byContrast = new Float32Array(256)
  for (let v = 0; v < 256; v++) byContrast[v] = ramp(lo, 0.9 * T, v)

  const FAR = 1e4
  const d = new Float32Array(n)
  let empty = true
  for (let i = 0; i < n; i++) {
    const a = s[i] > lo ? byContrast[s[i]] * lineness(i) : 0
    d[i] = a > 0 ? (1 - a) * FAINT * side : FAR
    if (a > 0) empty = false
  }
  const out = new Uint8Array(n)
  if (empty) return { data: out.fill(255), w, h, empty }

  // 두 번 훑어 거리를 퍼뜨린다 (가로세로 1, 대각선 √2)
  const D = Math.SQRT2
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      let v = d[i]
      if (x > 0) v = Math.min(v, d[i - 1] + 1)
      if (y > 0) {
        v = Math.min(v, d[i - w] + 1)
        if (x > 0) v = Math.min(v, d[i - w - 1] + D)
        if (x < w - 1) v = Math.min(v, d[i - w + 1] + D)
      }
      d[i] = v
    }
  const k = 255 / (MAP_RANGE * side)
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x
      let v = d[i]
      if (x < w - 1) v = Math.min(v, d[i + 1] + 1)
      if (y < h - 1) {
        v = Math.min(v, d[i + w] + 1)
        if (x < w - 1) v = Math.min(v, d[i + w + 1] + D)
        if (x > 0) v = Math.min(v, d[i + w - 1] + D)
      }
      d[i] = v
      out[i] = Math.min(255, v * k + 0.5)
    }
  return { data: out, w, h, empty }
}
