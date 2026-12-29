/** 그림에 투명한 곳이 없는가. 배경이 투명해야 하는 용도를 골랐을 때 만들기 전에 알리려고 본다 */

import { useEffect, useState } from 'react'
import type { ImageFile } from '../types'
import { isSolid, loadImage, rasterize } from '../engine/image'
import { previewPlacement } from '../engine/canvas'

/** 이만큼 줄여서 봐도 배경이 투명한지는 알 수 있다 */
const LOOK_PX = 256

/** @param image 볼 필요가 없으면 null */
export function useSolid(image: ImageFile | null): boolean {
  const [solid, setSolid] = useState<ImageFile | null>(null)
  useEffect(() => {
    if (!image) return
    let cancelled = false
    loadImage(image.dataUrl)
      .then((img) => {
        const place = previewPlacement(image.width, image.height, { canvasRatio: 'original', canvasFit: 'pad', padding: 0 }, LOOK_PX)
        if (!cancelled) setSolid(isSolid(rasterize(img, place, null), place) ? image : null)
      })
      .catch(() => {
        // 그림을 열지 못하는 오류는 미리보기가 알린다
      })
    return () => {
      cancelled = true
    }
  }, [image])
  return image !== null && solid === image
}
