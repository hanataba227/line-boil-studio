/**
 * 픽셀 → 팔레트 번호. 모든 프레임이 같은 표를 쓰므로, 색이 그대로인 픽셀은 번호도 그대로다.
 *
 * gifenc의 applyPalette는 비슷한 색을 한 칸으로 묶고 프레임마다 처음 만난 색으로 칸의 번호를 정해서,
 * 멈춘 곳의 색이 프레임마다 바뀐다. 여기서는 첫 프레임에서 구한 칸의 평균 색으로 한 번만 정한다.
 */

import { nearestColorIndex, type Palette } from 'gifenc'

const BINS = 65536
/** 채널마다 위 5비트 (r은 낮은 바이트) */
const bin555 = (v: number) => ((v & 0xf8) << 7) | ((v >>> 6) & 0x3e0) | ((v >>> 19) & 0x1f)
/** 알파까지 채널마다 위 4비트 */
const bin4444 = (v: number) => ((v >>> 4) & 0xf) | ((v >>> 8) & 0xf0) | ((v >>> 12) & 0xf00) | ((v >>> 16) & 0xf000)

const pixels = (d: Uint8ClampedArray) => new Uint32Array(d.buffer, d.byteOffset, d.length >> 2)

/**
 * @param first 첫 프레임 (팔레트를 만든 것과 같은 RGBA)
 * @returns 돌려주는 배열은 다음 호출에서 다시 쓴다
 */
export function colorMapper(first: Uint8ClampedArray, palette: Palette, alpha: boolean): (rgba: Uint8ClampedArray) => Uint8Array {
  const bin = alpha ? bin4444 : bin555
  const channels = alpha ? 4 : 3
  const sums = new Float64Array(BINS * 5) // 칸마다 r, g, b, a, 픽셀 수
  const src = pixels(first)
  for (let i = 0; i < src.length; i++) {
    const v = src[i]
    const s = bin(v) * 5
    sums[s] += v & 0xff
    sums[s + 1] += (v >>> 8) & 0xff
    sums[s + 2] += (v >>> 16) & 0xff
    sums[s + 3] += v >>> 24
    sums[s + 4]++
  }
  const table = new Int16Array(BINS).fill(-1)
  for (let k = 0; k < BINS; k++) {
    const count = sums[k * 5 + 4]
    if (count) table[k] = nearestColorIndex(palette, Array.from(sums.subarray(k * 5, k * 5 + channels), (v) => v / count))
  }
  const index = new Uint8Array(src.length)
  return (rgba) => {
    const px = pixels(rgba)
    for (let i = 0; i < px.length; i++) {
      const k = bin(px[i])
      // 첫 프레임에 없던 칸은 처음 만난 색으로 정하고 뒤 프레임도 그대로 쓴다
      if (table[k] < 0) table[k] = nearestColorIndex(palette, Array.from(rgba.subarray(i * 4, i * 4 + channels)))
      index[i] = table[k]
    }
    return index
  }
}
