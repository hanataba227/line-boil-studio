import type { CSSProperties } from 'react'
import type { CanvasLayout } from '../engine/canvas'

/** 캔버스와 같은 크기의 상자 안에서 원본 그림이 놓일 자리 */
export function originalStyle(l: CanvasLayout, img: { width: number; height: number }): CSSProperties {
  return {
    left: `${(l.x / l.boxW) * 100}%`,
    top: `${(l.y / l.boxH) * 100}%`,
    width: `${(img.width / l.boxW) * 100}%`,
    height: `${(img.height / l.boxH) * 100}%`,
  }
}
