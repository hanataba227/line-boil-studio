/**
 * 프레임 렌더러 (순수 함수 — Worker / 메인 스레드 공용)
 *
 * - 노이즈 필드를 리매핑 루프 안에서 직접 bilinear 샘플링 (원본 크기 변위 배열 없음)
 * - 투명 이미지는 premultiplied 공간에서 보간 (가장자리 검은 번짐 방지)
 * - lineOnly: 선 주변만 움직인다. lineVer 1은 결과를 원본과 섞고, 2는 선 지도로 이동량을 줄인다
 * - 고정 마스크와 가장자리도 이동량을 줄인다. 섞지 않으므로 경계에서 선이 두 겹이 되지 않는다
 * - style 'smooth': 노이즈 필드 두 개를 원형으로 섞어 끊김 없이 순환
 */

import type { BoilStyle, LineVersion } from '../types'
import { blendCircular, generateEvenNoiseField, generateNoiseField, type NoiseField } from './displacement'
import type { Rect } from './hold'
import { MAP_RANGE, type Plane } from './linemap'
import { mulberry32 } from './rng'

export interface RenderSpec {
  frameCount: number
  style: BoilStyle
  /** 렌더 해상도 기준 최대 변위(px) */
  strength: number
  /** 노이즈 격자 크기 (원본 이미지 공간 기준) */
  noiseW: number
  noiseH: number
  /** calc 1의 블러 비율 (blurSigma가 있으면 쓰지 않는다) */
  blurRatio: number
  /** calc 2의 블러 반경(격자 칸). 있으면 모든 칸의 세기가 고른 방식으로 만든다 */
  blurSigma?: number
  lineOnly: boolean
  /** 1: 어두운 픽셀을 선으로 보는 예전 방식 / 2: 선 지도 */
  lineVer: LineVersion
  /** lineVer 1: 0–1, 이 어두움 이상이면 선으로 본다 */
  lineThreshold: number
  /** 그림의 짧은 변(렌더 px, spec.ts의 sizeSide). 선 지도의 거리를 렌더 px로 바꿀 때 쓴다 */
  side: number
  /** 판의 끝에서 수직인 이동을 줄이는 폭(렌더 px). 0이면 끔 (calc 1) */
  edge: number
  /** 판에서 그림이 놓인 자리(렌더 px). lines나 hold가 있으면 꼭 있어야 한다 */
  place?: Rect
  /** 선 지도 (linemap.ts). lineOnly이고 lineVer 2면 꼭 있어야 한다 */
  lines?: Plane
  /** 고정 마스크: 0 떨림 ~ 255 고정 */
  hold?: Plane
}

/** 선 주위에서 움직임이 0까지 줄어드는 폭 (짧은 변의 비율). 이동량의 2배가 더 넓으면 그쪽을 쓴다 */
export const LINE_FALL = 0.02

/** 선 지도를 읽을 때 쓰는 길이(렌더 px): 거리 1칸, 줄어드는 폭, 지도 1칸만큼의 여유 */
export function lineScale(side: number, place: Rect, lines: { w: number }) {
  return { unit: (MAP_RANGE * side) / 255, fall: LINE_FALL * side, slack: place.w / lines.w + 0.5 }
}

export function hasTransparency(data: Uint8ClampedArray): boolean {
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 255) return true
  }
  return false
}

export function premultiply(src: ImageData): ImageData {
  const out = new ImageData(new Uint8ClampedArray(src.data), src.width, src.height)
  const d = out.data
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255
    d[i] *= a
    d[i + 1] *= a
    d[i + 2] *= a
  }
  return out
}

export function unpremultiply(img: ImageData): void {
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]
    if (a > 0 && a < 255) {
      const k = 255 / a
      d[i] = d[i] * k
      d[i + 1] = d[i + 1] * k
      d[i + 2] = d[i + 2] * k
    }
  }
}

/** 프레임별 노이즈 필드를 순서대로 만든다 (시드 → 결정적) */
export function* noiseFrames(spec: RenderSpec, seed: number): Generator<NoiseField> {
  const rand = mulberry32(seed)
  const { noiseW: w, noiseH: h, blurRatio, blurSigma, frameCount } = spec
  const field = () =>
    blurSigma === undefined ? generateNoiseField(w, h, blurRatio, rand) : generateEvenNoiseField(w, h, blurSigma, rand)
  if (spec.style === 'smooth') {
    const a = field()
    const b = field()
    const buf: NoiseField = { w, h, dx: new Float32Array(w * h), dy: new Float32Array(w * h) }
    for (let f = 0; f < frameCount; f++) {
      yield blendCircular(a, b, (2 * Math.PI * f) / frameCount, buf)
    }
  } else {
    for (let f = 0; f < frameCount; f++) yield field()
  }
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/** 렌더 px → 원본 그림을 덮는 지도의 칸. 그림 밖(여백)은 끝 값을 이어 쓴다 */
function mapAxis(n: number, start: number, len: number, cells: number) {
  const i0 = new Int32Array(n)
  const i1 = new Int32Array(n)
  const t = new Float32Array(n)
  for (let p = 0; p < n; p++) {
    const u = Math.min(cells - 1, Math.max(0, ((p + 0.5 - start) / len) * cells - 0.5))
    i0[p] = u | 0
    i1[p] = Math.min(cells - 1, i0[p] + 1)
    t[p] = u - i0[p]
  }
  return { i0, i1, t }
}

/** 배치된 지도를 렌더 px 좌표로 읽는 함수 (bilinear, 0–255) */
function planeReader({ data, w, h }: Plane, place: Rect, W: number, H: number): (x: number, y: number) => number {
  const cx = mapAxis(W, place.x, place.w, w)
  const cy = mapAxis(H, place.y, place.h, h)
  return (x, y) => {
    const r0 = cy.i0[y] * w
    const r1 = cy.i1[y] * w
    const a = cx.i0[x]
    const b = cx.i1[x]
    const t = cx.t[x]
    const top = data[r0 + a] + (data[r0 + b] - data[r0 + a]) * t
    const bot = data[r1 + a] + (data[r1 + b] - data[r1 + a]) * t
    return top + (bot - top) * cy.t[y]
  }
}

/**
 * 한 프레임 렌더
 *
 * 이동량 d = 노이즈 × 선(g) × (1 − 고정) × 가장자리.
 * g는 줄이기 전의 이동량 R로 정한다. 선에서 R 안쪽은 1, 그 밖에서 부드럽게 0이 된다.
 *
 * @param src  입력 (투명 이미지는 premultiplied 상태로 전달)
 * @param out  결과를 쓸 ImageData (src와 같은 크기)
 */
export function renderFrame(src: ImageData, field: NoiseField, spec: RenderSpec, out: ImageData): void {
  const { width: W, height: H } = src
  const s = src.data
  const d = out.data
  const { w: nw, h: nh, dx: fdx, dy: fdy } = field
  const amp = 2 * spec.strength
  const wMax = W - 1
  const hMax = H - 1
  const W4 = W * 4

  // 열 방향 노이즈 좌표는 행마다 같으므로 미리 계산
  const nx0 = new Int32Array(W)
  const nx1 = new Int32Array(W)
  const ntx = new Float32Array(W)
  for (let x = 0; x < W; x++) {
    const nx = W > 1 ? (x / W) * (nw - 1) : 0
    const i0 = Math.floor(nx)
    nx0[x] = i0
    nx1[x] = Math.min(nw - 1, i0 + 1)
    ntx[x] = nx - i0
  }

  const { place, edge } = spec
  if (spec.lineOnly && spec.lineVer === 2 && !spec.lines) throw new Error('선 지도가 없습니다.')
  if ((spec.lines || spec.hold) && !place) throw new Error('지도의 배치가 없습니다.')
  const lineDist = spec.lineOnly && spec.lineVer === 2 ? planeReader(spec.lines!, place!, W, H) : null
  const { unit, fall, slack } = lineDist ? lineScale(spec.side, place!, spec.lines!) : { unit: 0, fall: 1, slack: 0 }
  const held = spec.hold ? planeReader(spec.hold, place!, W, H) : null

  const blendLines = spec.lineOnly && spec.lineVer === 1
  const t = spec.lineThreshold
  const e0 = t - 0.12
  const e1 = t + 0.12

  for (let y = 0; y < H; y++) {
    const ny = H > 1 ? (y / H) * (nh - 1) : 0
    const ny0 = Math.floor(ny)
    const ny1 = Math.min(nh - 1, ny0 + 1)
    const nty = ny - ny0
    const r0 = ny0 * nw
    const r1 = ny1 * nw

    for (let x = 0; x < W; x++) {
      const a0 = r0 + nx0[x]
      const a1 = r0 + nx1[x]
      const b0 = r1 + nx0[x]
      const b1 = r1 + nx1[x]
      const tx = ntx[x]
      const top = fdx[a0] + (fdx[a1] - fdx[a0]) * tx
      const bot = fdx[b0] + (fdx[b1] - fdx[b0]) * tx
      const topY = fdy[a0] + (fdy[a1] - fdy[a0]) * tx
      const botY = fdy[b0] + (fdy[b1] - fdy[b0]) * tx
      let ddx = (top + (bot - top) * nty - 0.5) * amp
      let ddy = (topY + (botY - topY) * nty - 0.5) * amp
      const o = (y * W + x) * 4

      let k = 1
      if (lineDist) {
        const R = Math.sqrt(ddx * ddx + ddy * ddy)
        const band = 2 * R > fall ? 2 * R : fall
        k = (R + band + slack - lineDist(x, y) * unit) / band
        k = k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k)
      }
      if (held && k > 0) k *= 1 - held(x, y) / 255
      if (k === 0) {
        d[o] = s[o]
        d[o + 1] = s[o + 1]
        d[o + 2] = s[o + 2]
        d[o + 3] = s[o + 3]
        continue
      }
      if (k < 1) {
        ddx *= k
        ddy *= k
      }
      if (edge > 0) {
        const ex = x < wMax - x ? x : wMax - x
        const ey = y < hMax - y ? y : hMax - y
        if (ex < edge) ddx *= ex / edge
        if (ey < edge) ddy *= ey / edge
      }

      let cx = x + ddx
      let cy = y + ddy
      cx = cx < 0 ? 0 : cx > wMax ? wMax : cx
      cy = cy < 0 ? 0 : cy > hMax ? hMax : cy
      const x0 = cx | 0
      const y0 = cy | 0
      const x1 = x0 < wMax ? x0 + 1 : wMax
      const y1 = y0 < hMax ? y0 + 1 : hMax
      const fx = cx - x0
      const fy = cy - y0
      const w00 = (1 - fx) * (1 - fy)
      const w10 = fx * (1 - fy)
      const w01 = (1 - fx) * fy
      const w11 = fx * fy
      const i00 = y0 * W4 + x0 * 4
      const i10 = y0 * W4 + x1 * 4
      const i01 = y1 * W4 + x0 * 4
      const i11 = y1 * W4 + x1 * 4

      let r = s[i00] * w00 + s[i10] * w10 + s[i01] * w01 + s[i11] * w11
      let g = s[i00 + 1] * w00 + s[i10 + 1] * w10 + s[i01 + 1] * w01 + s[i11 + 1] * w11
      let b = s[i00 + 2] * w00 + s[i10 + 2] * w10 + s[i01 + 2] * w01 + s[i11 + 2] * w11
      let a = s[i00 + 3] * w00 + s[i10 + 3] * w10 + s[i01 + 3] * w01 + s[i11 + 3] * w11

      if (blendLines) {
        // premultiplied 값 기준 "불투명하고 어두운 정도" = a - luma (0–1)
        const darkSrc = (s[o + 3] - (0.299 * s[o] + 0.587 * s[o + 1] + 0.114 * s[o + 2])) / 255
        const darkOut = (a - (0.299 * r + 0.587 * g + 0.114 * b)) / 255
        const m = smoothstep(e0, e1, darkSrc > darkOut ? darkSrc : darkOut)
        r = s[o] + (r - s[o]) * m
        g = s[o + 1] + (g - s[o + 1]) * m
        b = s[o + 2] + (b - s[o + 2]) * m
        a = s[o + 3] + (a - s[o + 3]) * m
      }

      // Uint8ClampedArray가 반올림·클램프한다
      d[o] = r
      d[o + 1] = g
      d[o + 2] = b
      d[o + 3] = a
    }
  }
}

/**
 * 프레임을 하나씩 렌더해 콜백으로 넘긴다 (스트리밍 — 출력 버퍼 1개 재사용).
 * 콜백이 끝나면 버퍼 내용이 다음 프레임으로 덮어써지므로, 보관하려면 복사해야 한다.
 */
export function forEachFrame(
  src: ImageData,
  spec: RenderSpec,
  seed: number,
  onFrame: (frame: ImageData, index: number) => void,
): void {
  const alpha = hasTransparency(src.data)
  const input = alpha ? premultiply(src) : src
  const out = new ImageData(src.width, src.height)
  let i = 0
  for (const field of noiseFrames(spec, seed)) {
    renderFrame(input, field, spec, out)
    if (alpha) unpremultiply(out)
    onFrame(out, i++)
  }
}

/** 모든 프레임을 배열로 (미리보기처럼 작은 해상도용) */
export function generateFrames(
  src: ImageData,
  spec: RenderSpec,
  seed: number,
  onFrame?: (done: number, total: number) => void,
): ImageData[] {
  const frames: ImageData[] = []
  forEachFrame(src, spec, seed, (f, i) => {
    frames.push(new ImageData(new Uint8ClampedArray(f.data), f.width, f.height))
    onFrame?.(i + 1, spec.frameCount)
  })
  return frames
}
