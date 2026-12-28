import { describe, it, expect, vi } from 'vitest'
import type { ImageFile } from '../../types'
import { HoldMask } from '../hold-mask'

const image: ImageFile = { name: 'a', width: 400, height: 500, dpi: null, dataUrl: 'data:a', format: 'PNG' }
const dab = (h: HoldMask, x: number, y = 100, erase = false) => {
  h.begin()
  h.line({ x, y }, { x, y }, 20, erase)
  h.end()
}

describe('HoldMask', () => {
  it('획이 끝날 때만 version이 오르고, 그리는 동안에는 바뀐 네모를 알린다', () => {
    const h = new HoldMask(image)
    const rects = vi.fn()
    h.subscribe(rects)
    h.begin()
    h.line({ x: 50, y: 50 }, { x: 90, y: 50 }, 10, false)
    expect(h.version).toBe(0)
    expect(rects).toHaveBeenLastCalledWith(expect.objectContaining({ x: expect.any(Number), w: expect.any(Number) }))
    h.end()
    expect(h.version).toBe(1)
    expect(h.stats.empty).toBe(false)
  })

  it('되돌리기는 20번까지, 한 획씩', () => {
    const h = new HoldMask(image)
    for (let i = 0; i < 25; i++) dab(h, 10 + i * 15)
    let n = 0
    for (; h.canUndo; n++) h.undo()
    expect(n).toBe(20)
    expect(h.stats.empty).toBe(false)
  })

  it('취소한 획은 흔적도, 되돌릴 것도 남기지 않는다', () => {
    const h = new HoldMask(image)
    dab(h, 100)
    const before = h.plane.data.slice()
    h.begin()
    h.line({ x: 300, y: 300 }, { x: 300, y: 300 }, 40, false)
    h.cancel()
    expect(h.plane.data).toEqual(before)
    expect(h.version).toBe(1)
    // 그리는 도중의 되돌리기는 그 획만 없앤다
    h.begin()
    h.line({ x: 300, y: 300 }, { x: 300, y: 300 }, 40, false)
    h.undo()
    h.end()
    expect(h.plane.data).toEqual(before)
    h.undo()
    expect(h.stats.empty).toBe(true)
  })

  it('같은 붓으로 지우면 칠한 곳이 없는 것이 된다', () => {
    const h = new HoldMask(image)
    dab(h, 100)
    dab(h, 100, 100, true)
    expect(h.stats).toEqual({ empty: true, percent: 0, full: false })
    expect(h.snapshot()).toBeNull()
  })

  it('바뀐 것이 없는 획은 세지 않는다', () => {
    const h = new HoldMask(image)
    dab(h, -300)
    dab(h, 100, 100, true)
    expect([h.version, h.canUndo]).toEqual([0, false])
    dab(h, 100)
    dab(h, 100)
    expect(h.version).toBe(1)
  })

  it('긋는 도중에 되돌리거나 뒤집으면 획은 거기서 끝난다', () => {
    const h = new HoldMask(image)
    const draw = (x: number) => h.line({ x, y: 100 }, { x, y: 100 }, 20, false)
    h.begin()
    draw(100)
    h.undo()
    draw(200)
    h.end()
    expect([h.stats.empty, h.version]).toEqual([true, 0])
    h.begin()
    draw(100)
    h.invert()
    const after = h.plane.data.slice()
    draw(100)
    h.end()
    expect(h.plane.data).toEqual(after)
    expect(h.version).toBe(2)
  })

  it('모두 지우기는 되돌릴 수 있고, 다른 일을 하면 cleared가 풀린다', () => {
    const h = new HoldMask(image)
    dab(h, 100)
    const painted = h.plane.data.slice()
    h.clear()
    expect([h.stats.empty, h.cleared]).toEqual([true, true])
    h.undo()
    expect(h.plane.data).toEqual(painted)
    expect(h.cleared).toBe(false)
    h.clear()
    dab(h, 200)
    expect(h.cleared).toBe(false)
  })

  it('넘긴 사본은 그 뒤에 칠한 것과 섞이지 않는다. 칠한 곳이 없으면 null', () => {
    const h = new HoldMask(image)
    expect(h.snapshot()).toBeNull()
    dab(h, 100)
    const copy = h.snapshot()!
    const sum = copy.data.reduce((a, b) => a + b, 0)
    h.invert()
    expect(copy.data.reduce((a, b) => a + b, 0)).toBe(sum)
    dab(h, 300, 300, true)
    h.undo()
    h.undo()
    expect(h.plane.data).toEqual(copy.data)
  })
})
