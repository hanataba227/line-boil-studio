import { describe, it, expect } from 'vitest'
import { detailWindow } from '../thumb'

/** w×h 흰 바탕(255)에 (x0,y0)부터 size×size 체커 무늬를 그린 밝기 배열 */
function canvas(w: number, h: number, x0: number, y0: number, size: number): Float32Array {
  const g = new Float32Array(w * h).fill(255)
  for (let y = y0; y < y0 + size; y++) for (let x = x0; x < x0 + size; x++) g[y * w + x] = (x + y) % 2 ? 0 : 255
  return g
}

describe('썸네일 영역 고르기 (detailWindow)', () => {
  it('선(밝기 변화)이 몰려 있는 곳을 고른다', () => {
    const pos = detailWindow(canvas(100, 80, 70, 50, 20), 100, 80, 20)
    expect(Math.abs(pos.x - 70)).toBeLessThanOrEqual(3)
    expect(Math.abs(pos.y - 50)).toBeLessThanOrEqual(3)
  })

  it('아무것도 없으면 가운데를 고른다', () => {
    expect(detailWindow(new Float32Array(100 * 80).fill(255), 100, 80, 20)).toEqual({ x: 40, y: 30 })
  })

  it('창이 이미지보다 크면 (0, 0)', () => {
    expect(detailWindow(new Float32Array(10 * 10).fill(255), 10, 10, 40)).toEqual({ x: 0, y: 0 })
  })
})
