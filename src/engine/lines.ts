/**
 * 그림의 선 지도 (lineVer 2) — 미리보기, 비교, 받기가 같은 지도를 나눠 쓴다
 *
 * 그림마다 1단계(대비)는 한 번만 하고, 민감도별 지도는 최근 몇 개만 둔다.
 * 그림을 더 쓰지 않으면 함께 사라진다.
 */

import type { ImageFile } from '../types'
import { buildLines } from './frame-client'
import { loadImage, rasterizeForLines } from './image'
import type { LineContrast, LineMap } from './linemap'

const KEEP = 4

interface Entry {
  contrast?: Promise<LineContrast>
  maps: Map<number, Promise<LineMap>>
}
const entries = new WeakMap<ImageFile, Entry>()

export function lineMapFor(image: ImageFile, sensitivity: number): Promise<LineMap> {
  let entry = entries.get(image)
  if (!entry) entries.set(image, (entry = { maps: new Map() }))
  const { maps } = entry
  let map = maps.get(sensitivity)
  if (!map) {
    const contrast = entry.contrast
    const made = contrast
      ? contrast.then((c) => buildLines({ contrast: c }, sensitivity))
      : loadImage(image.dataUrl).then((img) => buildLines(rasterizeForLines(img, image.width, image.height), sensitivity))
    entry.contrast ??= made.then((m) => m.contrast)
    map = made.then((m) => m.map)
    // 실패한 것은 남기지 않는다. 다음에 다시 만든다
    map.catch(() => entries.delete(image))
    entry.contrast.catch(() => {})
  }
  // 방금 쓴 것을 맨 뒤로
  maps.delete(sensitivity)
  maps.set(sensitivity, map)
  if (maps.size > KEEP) maps.delete(maps.keys().next().value!)
  return map
}
