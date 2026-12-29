/**
 * 스트리밍 APNG 인코더
 *
 * 프레임을 받는 즉시 필터링·압축(fdAT)하고 원본 픽셀은 버린다 → 프레임 수와 무관하게 메모리 일정.
 * - RGBA(풀컬러): 행마다 5가지 PNG 필터 중 오차합이 가장 작은 것 선택
 * - 인덱스(256색): 팔레트 + tRNS, 필터 없음
 *
 * encodePng: 같은 청크·필터 코드로 만드는 단일 RGBA PNG (PNG 프레임·스프라이트 시트용)
 */

import { deflate } from 'pako'

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(bytes: Uint8Array, start: number, end: number): number {
  let c = 0xffffffff
  for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  view.setUint32(8 + data.length, crc32(out, 4, 8 + data.length))
  return out
}

function u32(...vals: number[]): Uint8Array {
  const out = new Uint8Array(vals.length * 4)
  const v = new DataView(out.buffer)
  vals.forEach((x, i) => v.setUint32(i * 4, x))
  return out
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
}

/** RGBA 행 필터링 (적응형) */
function filterRgba(rgba: Uint8Array, w: number, h: number): Uint8Array {
  const stride = w * 4
  const out = new Uint8Array(h * (stride + 1))
  const cand = [0, 1, 2, 3, 4].map(() => new Uint8Array(stride))
  for (let y = 0; y < h; y++) {
    const row = y * stride
    const prev = row - stride
    let best = 0
    let bestSum = Infinity
    for (let f = 0; f < 5; f++) {
      const c = cand[f]
      let sum = 0
      for (let i = 0; i < stride; i++) {
        const x = rgba[row + i]
        const a = i >= 4 ? rgba[row + i - 4] : 0
        const b = y > 0 ? rgba[prev + i] : 0
        const cc = y > 0 && i >= 4 ? rgba[prev + i - 4] : 0
        let v: number
        switch (f) {
          case 0: v = x; break
          case 1: v = x - a; break
          case 2: v = x - b; break
          case 3: v = x - ((a + b) >> 1); break
          default: v = x - paeth(a, b, cc)
        }
        v &= 0xff
        c[i] = v
        sum += v < 128 ? v : 256 - v
        if (sum >= bestSum) break
      }
      if (sum < bestSum) {
        bestSum = sum
        best = f
      }
    }
    const o = y * (stride + 1)
    out[o] = best
    // 선택된 필터를 다시 계산 (조기 중단된 후보가 있을 수 있으므로)
    const c = cand[best]
    for (let i = 0; i < stride; i++) {
      const x = rgba[row + i]
      const a = i >= 4 ? rgba[row + i - 4] : 0
      const b = y > 0 ? rgba[prev + i] : 0
      const cc = y > 0 && i >= 4 ? rgba[prev + i - 4] : 0
      switch (best) {
        case 0: c[i] = x; break
        case 1: c[i] = x - a; break
        case 2: c[i] = x - b; break
        case 3: c[i] = x - ((a + b) >> 1); break
        default: c[i] = x - paeth(a, b, cc)
      }
    }
    out.set(c, o + 1)
  }
  return out
}

function filterIndexed(idx: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(h * (w + 1))
  for (let y = 0; y < h; y++) out.set(idx.subarray(y * w, (y + 1) * w), y * (w + 1) + 1)
  return out
}

export interface ApngOptions {
  width: number
  height: number
  frameCount: number
  /** 1초에 보여 줄 장수 */
  fps: number
  /** 반복 횟수. 0이면 끝없이 */
  loops?: number
  /** 지정하면 인덱스 컬러(팔레트, RGBA 항목) 모드 */
  palette?: number[][]
}

export class ApngWriter {
  private parts: Uint8Array[] = []
  private seq = 0
  private frame = 0
  private readonly opts: ApngOptions

  constructor(opts: ApngOptions) {
    this.opts = opts
    const { width, height, frameCount, loops = 0, palette } = opts
    this.parts.push(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]))
    const ihdr = new Uint8Array(13)
    const v = new DataView(ihdr.buffer)
    v.setUint32(0, width)
    v.setUint32(4, height)
    ihdr[8] = 8 // bit depth
    ihdr[9] = palette ? 3 : 6 // indexed : RGBA
    this.parts.push(chunk('IHDR', ihdr))
    this.parts.push(chunk('acTL', u32(frameCount, loops)))
    if (palette) {
      const plte = new Uint8Array(palette.length * 3)
      const trns = new Uint8Array(palette.length)
      palette.forEach((c, i) => {
        plte.set([c[0], c[1], c[2]], i * 3)
        trns[i] = c.length > 3 ? c[3] : 255
      })
      this.parts.push(chunk('PLTE', plte))
      if (trns.some((a) => a < 255)) this.parts.push(chunk('tRNS', trns))
    }
  }

  /** @param pixels RGBA(풀컬러) 또는 팔레트 인덱스(인덱스 모드) */
  addFrame(pixels: Uint8Array | Uint8ClampedArray): void {
    const { width, height, fps, palette } = this.opts
    const raw =
      palette
        ? filterIndexed(pixels as Uint8Array, width, height)
        : filterRgba(pixels instanceof Uint8Array ? pixels : new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.length), width, height)
    const compressed = deflate(raw, { level: 6 })

    // fcTL: seq, w, h, x, y, delay_num(u16), delay_den(u16), dispose_op, blend_op(SOURCE)
    const fctl = new Uint8Array(26)
    const v = new DataView(fctl.buffer)
    v.setUint32(0, this.seq++)
    v.setUint32(4, width)
    v.setUint32(8, height)
    v.setUint32(12, 0)
    v.setUint32(16, 0)
    // 장마다 반올림하면 1초가 996ms가 되기도 한다. 시작하는 시각을 반올림해 합을 맞춘다
    const at = (i: number) => Math.round((i * 1000) / fps)
    v.setUint16(20, Math.min(65535, at(this.frame + 1) - at(this.frame)))
    v.setUint16(22, 1000)
    fctl[24] = 0 // dispose: none
    fctl[25] = 0 // blend: source (프레임이 이전 프레임을 완전히 대체)
    this.parts.push(chunk('fcTL', fctl))

    if (this.frame === 0) {
      this.parts.push(chunk('IDAT', compressed))
    } else {
      const fdat = new Uint8Array(4 + compressed.length)
      new DataView(fdat.buffer).setUint32(0, this.seq++)
      fdat.set(compressed, 4)
      this.parts.push(chunk('fdAT', fdat))
    }
    this.frame++
  }

  finish(): Uint8Array {
    if (this.frame !== this.opts.frameCount) {
      throw new Error(`APNG: 프레임 수 불일치 (${this.frame}/${this.opts.frameCount})`)
    }
    this.parts.push(chunk('IEND', new Uint8Array(0)))
    const total = this.parts.reduce((n, p) => n + p.length, 0)
    const out = new Uint8Array(total)
    let o = 0
    for (const p of this.parts) {
      out.set(p, o)
      o += p.length
    }
    this.parts = []
    return out
  }
}

/** RGBA 픽셀 → PNG 한 장 (8비트 RGBA, 적응형 필터) */
export function encodePng(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number): Uint8Array {
  const px = rgba instanceof Uint8Array ? rgba : new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.length)
  const ihdr = new Uint8Array(13)
  const v = new DataView(ihdr.buffer)
  v.setUint32(0, width)
  v.setUint32(4, height)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflate(filterRgba(px, width, height), { level: 6 })),
    chunk('IEND', new Uint8Array(0)),
  ]
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}
