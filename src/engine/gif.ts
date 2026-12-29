/**
 * GIF 쓰기. 한도가 있으면 넘지 않게 줄인다.
 *
 * 떨림은 거의 모든 픽셀을 조금씩 바꾸므로 "바뀐 곳만 저장"으로는 작아지지 않는다. 종이 결처럼 눈에 띄지 않는
 * 색 차이는 앞 장면을 그대로 두고(투명한 색 번호로 적는다) 선처럼 크게 바뀐 곳만 새로 적는다.
 */

import { GIFEncoder, nearestColorIndex, type Palette } from 'gifenc'

export interface GifFrames {
  width: number
  height: number
  /** 한 장을 보여 주는 시간 (ms) */
  delay: number
  palette: Palette
  /** 장면마다 픽셀의 팔레트 번호. 모든 장면이 같은 팔레트를 쓴다 */
  frames: Uint8Array[]
}

/**
 * 앞 장면 그대로 둘 색 차이 (채널마다 0–255). 앞의 것부터 써 보고 한도 안에 들어오면 멈춘다.
 * 20까지 올리면 옅은 연필 선이 점선처럼 부서진다
 */
const EASE_STEPS = [6, 12]

/** 가장 적게 쓴 색의 번호를 비운다. 그 색을 쓰던 픽셀은 가장 가까운 다른 색으로 바꾼다 */
function freeIndex(frames: Uint8Array[], palette: Palette): { keep: number; frames: Uint8Array[] } {
  if (palette.length < 256) return { keep: palette.length, frames }
  const used = new Float64Array(palette.length)
  for (const f of frames) for (let i = 0; i < f.length; i++) used[f[i]]++
  const keep = used.indexOf(Math.min(...used))
  if (used[keep] === 0) return { keep, frames }
  const near = nearestColorIndex(
    palette.map((c, i) => (i === keep ? [1e4, 1e4, 1e4] : c)),
    palette[keep],
  )
  return { keep, frames: frames.map((f) => f.map((v) => (v === keep ? near : v))) }
}

/**
 * 색 차이가 tolerance 이하인 픽셀은 앞 장면을 그대로 두고 GIF로 쓴다.
 * 바로 앞 장면이 아니라 지금 보이는 색과 견주므로, 조금씩 바뀌는 색이 쌓여도 차이는 tolerance를 넘지 않는다.
 */
export function writeEased(gif: GifFrames, tolerance: number): Uint8Array {
  const { width, height, delay } = gif
  const { keep, frames } = freeIndex(gif.frames, gif.palette)
  const palette = keep === gif.palette.length ? [...gif.palette, [0, 0, 0]] : gif.palette
  const close = new Uint8Array(65536)
  palette.forEach((a, i) =>
    palette.forEach((b, j) => {
      if (a.slice(0, 3).every((v, c) => Math.abs(v - b[c]) <= tolerance)) close[(i << 8) | j] = 1
    }),
  )

  const out = GIFEncoder()
  const shown = frames[0].slice()
  out.writeFrame(shown, width, height, { palette, delay, repeat: 0, dispose: 1 })
  const next = new Uint8Array(shown.length)
  for (const frame of frames.slice(1)) {
    for (let i = 0; i < next.length; i++) {
      const v = frame[i]
      if (close[(v << 8) | shown[i]]) next[i] = keep
      else next[i] = shown[i] = v
    }
    out.writeFrame(next, width, height, { delay, dispose: 1, transparent: true, transparentIndex: keep })
  }
  out.finish()
  return out.bytesView()
}

/** 한도 안에 들어오는 가장 덜 줄인 것. 모두 넘으면 가장 작은 것 */
export function easeGif(gif: GifFrames, plain: Uint8Array, maxBytes: number): { bytes: Uint8Array; eased: boolean } {
  let best = { bytes: plain, eased: false }
  for (const tolerance of EASE_STEPS) {
    if (best.bytes.length <= maxBytes) break
    const bytes = writeEased(gif, tolerance)
    if (bytes.length < best.bytes.length) best = { bytes, eased: true }
  }
  return best
}
