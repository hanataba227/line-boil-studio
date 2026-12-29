import { describe, it, expect } from 'vitest'
import UPNG from 'upng-js'
import { DEFAULT_PARAMS } from '../../constants/presets'
import { encodeAnimation } from '../frame-client'
import { generateFrames } from '../render'
import { mulberry32 } from '../rng'
import { buildSpec } from '../spec'

const SIZE = 120

const bytesOf = (b: Blob) =>
  new Promise<Uint8Array>((resolve) => {
    const f = new FileReader()
    f.onload = () => resolve(new Uint8Array(f.result as ArrayBuffer))
    f.readAsArrayBuffer(b)
  })

/** 비슷한 색의 작은 칸이 많은 그림: 여러 색이 한 묶음에 들어가 "처음 만난 색"이 프레임마다 달라진다 */
function picture(alpha: boolean) {
  const im = new ImageData(SIZE, SIZE)
  const rand = mulberry32(1)
  const cells = Array.from({ length: 400 }, () => 100 + Math.floor(rand() * 60))
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const [i, j] = [Math.floor(x / 6), Math.floor(y / 6)]
      const c = cells[j * 20 + i]
      const clear = alpha && Math.hypot(x - 60, y - 60) > 58
      im.data.set(clear ? [0, 0, 0, 0] : [c, c + (i % 5), c + 20 + (j % 5), 255], (y * SIZE + x) * 4)
    }
  return im
}

// GIF와 256색 APNG는 같은 표(colorMapper)를 쓴다. 풀어 볼 수 있는 APNG로 확인한다
describe.each([false, true])('256색 (투명 %s)', (transparent) => {
  it('떨림 결과가 같은 픽셀은 모든 장에서 색이 같다', async () => {
    const src = picture(transparent)
    const spec = buildSpec({ ...DEFAULT_PARAMS, strength: 1, scale: 8 }, SIZE, SIZE, 1)
    const frames = generateFrames(src, spec, 3).map((f) => new Uint32Array(f.data.buffer))
    const { blob: png } = await encodeAnimation(src, spec, 3, {
      format: 'APNG',
      fps: 8,
      transparent,
      compact: true,
      name: 'x',
      spriteLayout: 'grid',
    })
    const out = UPNG.toRGBA8(UPNG.decode((await bytesOf(png)).slice().buffer)).map((b) => new Uint32Array(b))
    const still = [...frames[0].keys()].filter((i) => frames.every((f) => f[i] === frames[0][i]))
    expect(still.length).toBeGreaterThan(200)
    expect(still.filter((i) => out.some((f) => f[i] !== out[0][i]))).toHaveLength(0)
  })
})
