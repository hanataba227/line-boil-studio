import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'

vi.mock('../../hooks/useLivePreview', () => ({ useLivePreview: () => null }))
const { default: HoldScreen } = await import('../hold/HoldScreen')
import { canvasLayout } from '../../engine/canvas'
import { DEFAULT_PARAMS } from '../../constants/presets'
import { HoldMask } from '../../state/hold-mask'
import type { ImageFile } from '../../types'
import { FIT, clampView, fitPlate, focusView, placePlate, zoomView } from '../hold/view'

const image: ImageFile = { name: 'a', width: 400, height: 500, dpi: null, dataUrl: 'data:a', format: 'PNG' }

// 그림 영역 424 × 524: 여백 12px을 빼면 그림이 1배로 놓인다
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(424)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(524)
})
afterEach(() => vi.restoreAllMocks())

function setup({ settled = true } = {}) {
  const hold = new HoldMask(image)
  const h = { onClose: vi.fn(), onTogglePlay: vi.fn() }
  const opener = document.createElement('button')
  document.body.append(opener)
  const utils = render(
    <HoldScreen image={image} params={DEFAULT_PARAMS} seed={1} playing hold={hold} returnTo={{ current: opener }} {...h} />,
  )
  // 막 열린 창은 잠깐 누르기를 받지 않는다
  const later = performance.now() + 1000
  if (settled) vi.spyOn(performance, 'now').mockReturnValue(later)
  return { hold, opener, ...h, ...utils }
}
const area = () => screen.getByRole('application')
const button = (name: string) => screen.getByRole('button', { name })
/** jsdom의 PointerEvent에는 pointerType과 좌표가 없어 직접 넣는다. 좌표는 원본 그림 px */
const point = (type: string, x: number, y: number, more: object = {}) => {
  const e = new Event(type, { bubbles: true, cancelable: true })
  Object.assign(e, { pointerType: 'touch', button: 0, buttons: 1, pointerId: 1, clientX: x + 12, clientY: y + 12, ...more })
  act(() => void area().dispatchEvent(e))
}
const at = (h: HoldMask, x: number, y: number) => {
  const { data, w } = h.plane
  return data[Math.floor((y * w) / 400) * w + Math.floor((x * w) / 400)]
}
const key = (code: string, init: KeyboardEventInit = {}, target: Element = area()) =>
  fireEvent.keyDown(target, { code, key: code, ...init })

describe('칠하는 창', () => {
  it('열면 그림에, 닫으면 연 버튼에 포커스가 간다', () => {
    const { opener, unmount } = setup()
    expect(area()).toHaveFocus()
    unmount()
    expect(opener).toHaveFocus()
  })

  it('누른 자리를 칠하고, 지우기로 지운다', () => {
    const { hold } = setup()
    point('pointerdown', 100, 100)
    point('pointermove', 200, 100)
    point('pointerup', 200, 100)
    expect([at(hold, 100, 100), at(hold, 150, 100), at(hold, 150, 200)]).toEqual([255, 255, 0])
    expect(hold.version).toBe(1)
    fireEvent.click(button('지우기'))
    point('pointerdown', 150, 100)
    point('pointerup', 150, 100)
    expect([at(hold, 100, 100), at(hold, 150, 100)]).toEqual([255, 0])
  })

  it('두 번째 손가락이 닿으면 그리던 획은 없던 일이 된다', () => {
    const { hold } = setup()
    point('pointerdown', 100, 100)
    point('pointerdown', 200, 200, { pointerId: 2 })
    point('pointermove', 260, 260, { pointerId: 2 })
    point('pointerup', 260, 260, { pointerId: 2 })
    point('pointermove', 120, 130)
    point('pointerup', 120, 130)
    expect(hold.stats.empty).toBe(true)
    expect(hold.canUndo).toBe(false)
    // 손을 모두 뗀 뒤에는 다시 칠한다
    fireEvent.click(button('맞추기'))
    point('pointerdown', 100, 100)
    point('pointerup', 100, 100)
    expect(at(hold, 100, 100)).toBe(255)
  })

  it('펜을 쓴 뒤에는 손가락으로 칠해지지 않는다. 펜 뒤쪽은 지우개다', () => {
    const { hold } = setup()
    point('pointerdown', 100, 100, { pointerType: 'pen' })
    point('pointerup', 100, 100, { pointerType: 'pen' })
    point('pointerdown', 300, 300)
    point('pointerup', 300, 300)
    expect([at(hold, 100, 100), at(hold, 300, 300)]).toEqual([255, 0])
    point('pointerdown', 100, 100, { pointerType: 'pen', buttons: 32 })
    point('pointerup', 100, 100, { pointerType: 'pen', buttons: 0 })
    expect(at(hold, 100, 100)).toBe(0)
  })

  it('펜으로 긋는 동안 닿은 손바닥은 무시한다. 먼저 닿아 있어도 펜은 칠해진다', () => {
    const { hold } = setup()
    const pen = { pointerType: 'pen' }
    const palm = { pointerId: 9 }
    point('pointerdown', 300, 400, palm)
    point('pointerdown', 100, 100, pen)
    point('pointermove', 310, 410, palm)
    point('pointermove', 200, 100, pen)
    point('pointerdown', 350, 450, { pointerId: 10 })
    point('pointermove', 250, 100, pen)
    point('pointerup', 250, 100, pen)
    point('pointerup', 310, 410, palm)
    expect([at(hold, 100, 100), at(hold, 250, 100), at(hold, 300, 400), at(hold, 350, 450)]).toEqual([255, 255, 0, 0])
    expect(hold.version).toBe(1)
  })

  it('여는 버튼을 두 번 눌러도 막 열린 창에는 칠해지지 않는다', () => {
    const { hold } = setup({ settled: false })
    point('pointerdown', 100, 100)
    point('pointerup', 100, 100)
    fireEvent.click(button('지우기'), { detail: 1 })
    expect(button('칠하기')).toHaveAttribute('aria-pressed', 'true')
    // 키보드로 누른 것은 바로 듣는다
    fireEvent.click(button('지우기'))
    expect(button('지우기')).toHaveAttribute('aria-pressed', 'true')
    expect([hold.version, hold.stats.empty]).toEqual([0, true])
  })

  it('Shift+화살표를 누르고 있는 동안은 한 획이라 한 번에 되돌아간다', () => {
    const { hold } = setup()
    key('Enter')
    for (let i = 0; i < 6; i++) key('ArrowRight', { shiftKey: true, repeat: i > 0 })
    fireEvent.keyUp(area(), { key: 'ArrowRight' })
    expect(hold.version).toBe(2)
    key('KeyZ', { key: 'z', ctrlKey: true })
    expect([at(hold, 200, 250), at(hold, 290, 250)]).toEqual([255, 0])
  })

  it('확대했을 때 화살표가 화면 끝에 닿으면 그림을 옮긴다. 옮기기에서는 화살표가 그림을 옮긴다', () => {
    const { hold, container } = setup()
    fireEvent.click(button('확대'))
    const top = () => parseFloat(container.querySelector('canvas')!.style.top)
    const before = top()
    for (let i = 0; i < 80; i++) key('ArrowDown')
    expect(top()).toBeLessThan(before - 300)
    key('Enter')
    // 그림의 맨 아래에 닿았다
    expect(at(hold, 200, 498)).toBe(255)
    fireEvent.click(button('옮기기'))
    const low = top()
    key('ArrowUp')
    expect(top()).toBe(low + 48)
  })

  it('되돌리기는 자판 배열을 따른다 (독일어 자판의 Z는 Y 자리)', () => {
    const { hold } = setup()
    key('Enter')
    key('KeyZ', { key: 'y', ctrlKey: true })
    expect(hold.stats.empty).toBe(false)
    key('KeyY', { key: 'z', ctrlKey: true })
    expect(hold.stats.empty).toBe(true)
  })

  it('키보드만으로 칠하고, 지우고, 되돌리고, 닫는다. 한글 입력 상태에서도 된다', () => {
    const { hold, onClose, onTogglePlay } = setup()
    key('Enter')
    expect(at(hold, 200, 250)).toBe(255)
    key('ArrowRight', { shiftKey: true })
    key('ArrowRight', { shiftKey: true })
    fireEvent.keyUp(area(), { key: 'Shift' })
    expect(at(hold, 232, 250)).toBe(255)
    key('KeyX', { key: 'ㅌ' })
    expect(button('지우기')).toHaveAttribute('aria-pressed', 'true')
    key('Enter')
    expect(at(hold, 232, 250)).toBe(0)
    key('KeyZ', { key: 'ㅋ', ctrlKey: true })
    expect(at(hold, 232, 250)).toBe(255)
    key('BracketRight', { key: ']' })
    expect(button('크게')).toHaveAttribute('aria-pressed', 'true')
    key('Space', { key: ' ' })
    expect(onTogglePlay).toHaveBeenCalledTimes(1)
    key('Escape')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('전부 칠하면 제목이 알려 준다', () => {
    setup()
    expect(screen.getByRole('dialog', { name: '떨지 않을 곳을 칠하세요' })).toBeInTheDocument()
    fireEvent.click(button('반대로'))
    expect(screen.getByRole('dialog', { name: '전부 칠해서 움직이는 곳이 없어요.' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('전부 칠해서')
  })

  it('그림 위의 손가락은 브라우저가 쓰지 않는다 (획 직후의 버튼이 삼켜지지 않게)', () => {
    setup()
    const e = new Event('touchstart', { bubbles: true, cancelable: true })
    area().dispatchEvent(e)
    expect(e.defaultPrevented).toBe(true)
  })

  it('칠하는 중에 창이 닫혀도 그때까지 칠한 것이 남는다', () => {
    const { hold, unmount } = setup()
    point('pointerdown', 100, 100)
    unmount()
    expect(hold.version).toBe(1)
    expect(at(hold, 100, 100)).toBe(255)
  })
})

describe('칠하는 창의 배치', () => {
  const plate = canvasLayout(400, 500, DEFAULT_PARAMS)
  const box = { w: 390, h: 500 }

  it('확대해도 가리킨 곳이 제자리에 있다', () => {
    const p = { x: 150, y: 220 }
    const before = placePlate(plate, box, FIT)
    const after = placePlate(plate, box, zoomView(plate, box, FIT, 3, p))
    const src = (a: typeof before) => [(p.x - a.left) / a.scale, (p.y - a.top) / a.scale]
    expect(src(after)[0]).toBeCloseTo(src(before)[0])
    expect(src(after)[1]).toBeCloseTo(src(before)[1])
  })

  it('판이 화면 밖으로 나가지 않고, 거의 맞춘 크기는 맞춘 것으로 본다', () => {
    const far = placePlate(plate, box, clampView(plate, box, { zoom: 2, x: 9999, y: -9999 }))
    expect(far.left).toBeLessThanOrEqual(24)
    expect(far.top + far.h).toBeGreaterThanOrEqual(box.h - 24)
    expect(clampView(plate, box, { zoom: 1.005, x: 40, y: 0 })).toEqual(FIT)
  })

  it('확대 버튼: 마지막으로 칠한 곳이 가운데에 오고, 아주 긴 그림은 폭이 찬다', () => {
    const v = focusView(plate, box, { x: 200, y: 250 })
    const a = placePlate(plate, box, v)
    expect(a.left + 200 * a.scale).toBeCloseTo(box.w / 2)
    const long = canvasLayout(400, 8000, DEFAULT_PARAMS)
    expect(fitPlate(long, box).step * fitPlate(long, box).w).toBeCloseTo(box.w - 24)
  })

  it('화면 크기를 아직 몰라도 숫자가 깨지지 않는다', () => {
    const a = placePlate(plate, { w: 0, h: 0 }, clampView(plate, { w: 0, h: 0 }, FIT))
    for (const v of Object.values(a)) expect(Number.isFinite(v)).toBe(true)
  })
})
