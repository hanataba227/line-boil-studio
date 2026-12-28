import type { Placement } from './canvas'
import { lineMapSize } from './linemap'

export function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('이미지를 로드할 수 없습니다.'))
    image.src = dataUrl
  })
}

/**
 * 이미지를 배치대로 그려 ImageData로 변환
 *
 * fill이 있으면 그 색 바탕에 합성하고, null이면 투명으로 둔다. (캔버스 기본값은 투명 검정이라
 * 그대로 두면 스케일링 시 가장자리 반투명 픽셀이 GIF에서 검정 테두리로 보인다.)
 */
export function rasterize(
  image: CanvasImageSource,
  { width, height, x, y, w, h }: Placement,
  fill: string | null,
): ImageData {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas 2D 컨텍스트를 가져올 수 없습니다.')
  if (fill) {
    ctx.fillStyle = fill
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, x, y, w, h)
  return ctx.getImageData(0, 0, canvas.width, canvas.height)
}

/** 선 지도용 원본: 배치와 바탕색 없이 그림만 줄인다. side는 lineContrast에 넘긴다 */
export function rasterizeForLines(image: CanvasImageSource, imgW: number, imgH: number): { img: ImageData; side: number } {
  const { w, h, side } = lineMapSize(imgW, imgH)
  return { img: rasterize(image, { width: w, height: h, x: 0, y: 0, w, h, factor: w / imgW }, null), side }
}
