/**
 * 스프라이트 시트 배치 계산 (Worker·UI 공용, 순수 함수)
 *
 * - 격자: 열 = ceil(√프레임 수), 행 = ceil(프레임 수 / 열) → 정사각형에 가깝게
 * - 가로 한 줄: 열 = 프레임 수, 행 = 1
 * 프레임 i는 (i % 열, ⌊i / 열⌋) 칸에 놓인다. 남는 칸은 배경으로 채운다.
 */

import type { SpriteLayout } from '../types'

/** 시트의 긴 변 한계(px) */
export const SPRITE_MAX_SIDE = 8192
/** 시트 전체 픽셀 한계 (RGBA 약 128MB) */
export const SPRITE_MAX_PIXELS = 32_000_000

export interface SpriteSize {
  cols: number
  rows: number
  width: number
  height: number
  /** 한계를 넘어 만들 수 없음 */
  tooBig: boolean
}

export function spriteGrid(frameCount: number, layout: SpriteLayout): { cols: number; rows: number } {
  const n = Math.max(1, frameCount)
  const cols = layout === 'row' ? n : Math.ceil(Math.sqrt(n))
  return { cols, rows: Math.ceil(n / cols) }
}

export function spriteSize(frameW: number, frameH: number, frameCount: number, layout: SpriteLayout): SpriteSize {
  const { cols, rows } = spriteGrid(frameCount, layout)
  const width = frameW * cols
  const height = frameH * rows
  return {
    cols,
    rows,
    width,
    height,
    tooBig: Math.max(width, height) > SPRITE_MAX_SIDE || width * height > SPRITE_MAX_PIXELS,
  }
}

/** 프레임 RGBA를 시트의 i번째 칸에 복사 */
export function blitFrame(
  sheet: Uint8ClampedArray,
  sheetW: number,
  frame: Uint8ClampedArray,
  frameW: number,
  frameH: number,
  index: number,
  cols: number,
): void {
  const x0 = (index % cols) * frameW
  const y0 = Math.floor(index / cols) * frameH
  const rowBytes = frameW * 4
  for (let y = 0; y < frameH; y++) {
    const src = y * rowBytes
    sheet.set(frame.subarray(src, src + rowBytes), ((y0 + y) * sheetW + x0) * 4)
  }
}
