/**
 * 떨지 않을 곳 — 그림 한 장에 칠해 둔 고정 마스크
 *
 * 그림에 딸린 값이라 설정, 링크, 내 프리셋에 넣지 않고, 그림이 바뀌면 새로 만든다.
 * 칠하는 동안 초당 수십 번 바뀌므로 React 상태가 아니라 구독으로 알린다.
 * - subscribe: 바뀔 때마다 (미리보기와 칠한 표시)
 * - version: 획이 끝나거나 버튼을 눌렀을 때만 오른다 (받아 둔 파일, 비교, 문구)
 */

import type { ImageFile } from '../types'
import { holdStats, invertHold, newHold, stamp, type HoldStats, type Rect } from '../engine/hold'
import type { Plane } from '../engine/linemap'

/** 되돌릴 수 있는 횟수. 한 번에 최대 1MB */
const UNDO_LIMIT = 20

export interface Point {
  x: number
  y: number
}

export class HoldMask {
  readonly plane: Plane
  version = 0
  /** 마지막에 한 일이 "모두 지우기"인가 */
  cleared = false
  private past: Uint8Array[] = []
  /** 그리고 있는 획을 시작하기 전 */
  private before: Uint8Array | null = null
  private listeners = new Set<(rect?: Rect) => void>()
  private counted: { version: number; stats: HoldStats } | null = null

  constructor(readonly image: ImageFile) {
    this.plane = newHold(image.width, image.height)
  }

  /** 넘겨받는 네모는 바뀐 곳(마스크 칸). 없으면 전체 */
  subscribe = (listener: (rect?: Rect) => void): (() => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  private emit(rect?: Rect): void {
    this.listeners.forEach((f) => f(rect))
  }

  private commit(before: Uint8Array): void {
    this.past.push(before)
    if (this.past.length > UNDO_LIMIT) this.past.shift()
    this.cleared = false
    this.version++
  }

  // ── 획 ──
  begin(): void {
    this.end()
    this.before = this.plane.data.slice()
  }

  /** 좌표와 반지름은 원본 그림 px */
  line(from: Point, to: Point, radius: number, erase: boolean): void {
    // 긋는 도중에 되돌리기나 반대로를 누르면 획은 거기서 끝난다
    if (!this.before) return
    const rect = stamp(this.plane, this.image.width, this.image.height, from, to, radius, erase)
    if (rect.w && rect.h) this.emit(rect)
  }

  end(): void {
    const { before } = this
    this.before = null
    // 그림 밖을 스쳤거나 이미 칠한 곳이면 한 일이 없다
    if (!before || before.every((v, i) => v === this.plane.data[i])) return
    this.commit(before)
    this.emit()
  }

  /** 그리던 획을 없던 일로 한다 */
  cancel(): void {
    if (!this.before) return
    this.plane.data.set(this.before)
    this.before = null
    this.emit()
  }

  // ── 버튼 ──
  get canUndo(): boolean {
    return this.past.length > 0
  }

  undo(): void {
    // 다른 손가락으로 획 도중에 눌렀으면 그 획만 없앤다
    if (this.before) return this.cancel()
    const last = this.past.pop()
    if (!last) return
    this.plane.data.set(last)
    this.cleared = false
    this.version++
    this.emit()
  }

  invert(): void {
    this.end()
    this.commit(this.plane.data.slice())
    invertHold(this.plane, this.image.width, this.image.height)
    this.emit()
  }

  clear(): void {
    this.end()
    this.commit(this.plane.data.slice())
    this.plane.data.fill(0)
    this.cleared = true
    this.emit()
  }

  /** 마지막으로 끝난 획까지의 넓이 */
  get stats(): HoldStats {
    if (this.counted?.version !== this.version) this.counted = { version: this.version, stats: holdStats(this.plane) }
    return this.counted.stats
  }

  /** 렌더에 넘길 사본. 칠한 곳이 없으면 null */
  snapshot(): Plane | null {
    return this.stats.empty ? null : { ...this.plane, data: this.plane.data.slice() }
  }
}
