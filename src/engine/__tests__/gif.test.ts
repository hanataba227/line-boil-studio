import { describe, it, expect } from 'vitest'
import { GIFEncoder, type Palette } from 'gifenc'
import { easeGif, writeEased, type GifFrames } from '../gif'
import { mulberry32 } from '../rng'

/** GIF를 풀어 장면마다 화면에 보이는 색을 돌려준다 (이 인코더가 쓰는 만큼만: 공용 팔레트, 전체 크기 장면) */
function decode(b: Uint8Array): { screens: number[][][]; delays: number[] } {
  const u16 = (i: number) => b[i] | (b[i + 1] << 8)
  const size = u16(6) * u16(8)
  const colors = 1 << ((b[10] & 7) + 1)
  const palette = Array.from({ length: colors }, (_, i) => [...b.slice(13 + i * 3, 16 + i * 3)])
  let p = 13 + colors * 3
  let clear = -1
  const screen: number[][] = Array(size).fill([-1, -1, -1])
  const screens: number[][][] = []
  const delays: number[] = []
  while (b[p] !== 0x3b) {
    if (b[p] === 0x21) {
      if (b[p + 1] === 0xf9) {
        clear = b[p + 3] & 1 ? b[p + 6] : -1
        delays.push(u16(p + 4) * 10)
      }
      for (p += 2; b[p]; p += b[p] + 1);
      p++
      continue
    }
    const min = b[p + 10]
    const data: number[] = []
    for (p += 11; b[p]; p += b[p] + 1) data.push(...b.slice(p + 1, p + 1 + b[p]))
    p++
    const out: number[] = []
    const [CLEAR, END] = [1 << min, (1 << min) + 1]
    let table: number[][] = []
    let bits = min + 1
    let prev: number[] | null = null
    for (let pos = 0; ; ) {
      let code = 0
      for (let k = 0; k < bits; k++, pos++) code |= ((data[pos >> 3] >> (pos & 7)) & 1) << k
      if (code === END) break
      if (code === CLEAR) {
        table = Array.from({ length: END + 1 }, (_, i) => [i])
        bits = min + 1
        prev = null
        continue
      }
      const entry: number[] = table[code] ?? [...prev!, prev![0]]
      out.push(...entry)
      if (prev && table.length < 4096) table.push([...prev, entry[0]])
      if (table.length === 1 << bits && bits < 12) bits++
      prev = entry
    }
    out.forEach((v, i) => v !== clear && (screen[i] = palette[v]))
    screens.push([...screen])
  }
  return { screens, delays }
}

const W = 40
const H = 30
const far = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])))

/** 회색 결 위에서 검은 선이 한 칸씩 움직이는 장면 */
function grain(colors: number): GifFrames {
  const rand = mulberry32(4)
  const palette: Palette = Array.from({ length: colors }, (_, i) => (i === 0 ? [0, 0, 0] : [i, i, i].map((v) => 120 + (v % 16) * 2)))
  const frames = [0, 1, 2, 3].map((n) =>
    Uint8Array.from({ length: W * H }, (_, i) => (i % W === 10 + n ? 0 : 1 + Math.floor(rand() * (colors - 1)))),
  )
  return { width: W, height: H, delay: 120, palette, frames }
}

function writePlain({ width, height, delay, palette, frames }: GifFrames): Uint8Array {
  const g = GIFEncoder()
  frames.forEach((f, i) => g.writeFrame(f, width, height, { palette: i ? undefined : palette, delay }))
  g.finish()
  return g.bytes()
}

describe('한도에 맞춘 GIF', () => {
  it.each([16, 256])('보이는 색은 정한 차이를 넘지 않고, 선은 그대로 움직인다 (%i색)', (colors) => {
    const gif = grain(colors)
    const { screens, delays } = decode(writeEased(gif, 12))
    expect(screens).toHaveLength(4)
    expect(delays).toEqual([120, 120, 120, 120])
    screens.forEach((s, n) => {
      const want = [...gif.frames[n]].map((v) => gif.palette[v])
      expect(Math.max(...s.map((c, i) => far(c, want[i])))).toBeLessThanOrEqual(12)
      expect(s.flatMap((c, i) => (c[0] === 0 ? [i % W] : []))).toEqual(Array(H).fill(10 + n))
    })
  })

  it('한도 안이면 그대로, 넘으면 줄인 것을 준다', () => {
    const gif = grain(16)
    const plain = writePlain(gif)
    expect(easeGif(gif, plain, plain.length)).toEqual({ bytes: plain, eased: false })
    const less = easeGif(gif, plain, plain.length - 1)
    expect(less.eased).toBe(true)
    expect(less.bytes.length).toBeLessThan(plain.length)
    // 맞출 수 없는 한도라도 가장 작은 것을 준다
    expect(easeGif(gif, plain, 1).bytes.length).toBeLessThanOrEqual(less.bytes.length)
  })
})
