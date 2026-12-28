/**
 * 칠한 곳 표시: 성긴 빗금과 두 겹 테두리
 *
 * 어떤 그림 위에서도 보이도록 밝은 선과 어두운 선을 나란히 둔다. 받는 파일에는 없다.
 */

import { HELD, type Rect } from '../../engine/hold'
import type { HoldMask } from '../../state/hold-mask'

/** 빗금 간격과 테두리 (화면 px) */
const HATCH_GAP = 16
const RING_OUTER = 3
const RING_INNER = 1.6

const paint = (name: string, alpha = 1) =>
  `rgb(${getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim()} / ${alpha})`

function newCanvas(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return { canvas, ctx: canvas.getContext('2d') }
}

function hatchTile(dpr: number): HTMLCanvasElement {
  const n = Math.round(HATCH_GAP * dpr)
  const { canvas, ctx } = newCanvas(n, n)
  if (!ctx) return canvas
  const stripe = (from: number, to: number, style: string) => {
    ctx.fillStyle = style
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const t = ((x + y) % n) / n
        if (t >= from && t < to) ctx.fillRect(x, y, 1, 1)
      }
  }
  stripe(0, 0.1, paint('deep', 0.8))
  stripe(0.1, 0.2, paint('ink', 0.85))
  return canvas
}

export class HoldMark {
  /** 칠한 칸만 불투명한 그림 (마스크 크기). 번진 바깥쪽은 멈춘 것이 아니므로 보여 주지 않는다 */
  private shape: ReturnType<typeof newCanvas>
  private tile: { dpr: number; canvas: HTMLCanvasElement } | null = null

  constructor(private hold: HoldMask) {
    this.shape = newCanvas(hold.plane.w, hold.plane.h)
    this.update()
  }

  /** 바뀐 네모(마스크 칸)만 다시 읽는다. 없으면 전체 */
  update(rect: Rect = { x: 0, y: 0, w: this.hold.plane.w, h: this.hold.plane.h }): void {
    if (rect.w <= 0 || rect.h <= 0 || !this.shape.ctx) return
    const { data, w } = this.hold.plane
    const img = new ImageData(rect.w, rect.h)
    for (let y = 0; y < rect.h; y++)
      for (let x = 0; x < rect.w; x++)
        if (data[(rect.y + y) * w + rect.x + x] === HELD) img.data[(y * rect.w + x) * 4 + 3] = 255
    this.shape.ctx.putImageData(img, rect.x, rect.y)
  }

  /**
   * @param at 그림이 놓인 자리 (캔버스 px)
   * @param plate 판이 놓인 자리. 꽉 채워 자르면 그림이 더 크므로 판 밖에는 그리지 않는다
   */
  draw(ctx: CanvasRenderingContext2D, at: Rect, plate: Rect, dpr: number): void {
    const { width, height } = ctx.canvas
    ctx.clearRect(0, 0, width, height)
    // 화면 크기를 아직 모르면 그릴 것이 없다
    if (!width || !height) return
    if (this.tile?.dpr !== dpr) this.tile = { dpr, canvas: hatchTile(dpr) }

    const layer = newCanvas(width, height)
    if (!layer.ctx) return
    const c = layer.ctx
    ctx.save()
    ctx.beginPath()
    ctx.rect(plate.x, plate.y, plate.w, plate.h)
    ctx.clip()
    const shape = (dx = 0, dy = 0) => c.drawImage(this.shape.canvas, at.x + dx, at.y + dy, at.w, at.h)
    const colored = (outline: () => void, style: string | CanvasPattern) => {
      c.globalCompositeOperation = 'source-over'
      c.clearRect(0, 0, width, height)
      outline()
      c.globalCompositeOperation = 'source-in'
      c.fillStyle = style
      c.fillRect(0, 0, width, height)
    }
    const flush = () => ctx.drawImage(layer.canvas, 0, 0)

    colored(shape, paint('deep', 0.12))
    flush()
    const hatch = ctx.createPattern(this.tile.canvas, 'repeat')
    if (hatch) {
      colored(shape, hatch)
      flush()
    }
    for (const [radius, name] of [[RING_OUTER, 'deep'], [RING_INNER, 'ink']] as const) {
      colored(() => {
        for (let i = 0; i < 12; i++) shape(Math.cos((i * Math.PI) / 6) * radius * dpr, Math.sin((i * Math.PI) / 6) * radius * dpr)
      }, paint(name))
      // 안쪽과 그림 밖은 뺀다
      c.globalCompositeOperation = 'destination-out'
      shape()
      c.globalCompositeOperation = 'destination-in'
      c.fillRect(at.x, at.y, at.w, at.h)
      flush()
    }
    ctx.restore()
  }
}
