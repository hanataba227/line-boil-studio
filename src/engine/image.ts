import type { Background } from '../types'

export function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('이미지를 로드할 수 없습니다.'))
    image.src = dataUrl
  })
}

/**
 * 이미지를 지정 크기로 그려 ImageData로 변환
 *
 * pad만큼 사방에 여백을 둔다 (가장자리 선이 늘어나 보이는 현상 방지).
 * background가 'white'면 흰 바탕에 합성한다. (캔버스 기본값은 투명 검정이라
 * 그대로 두면 스케일링 시 가장자리 반투명 픽셀이 GIF에서 검정 테두리로 보인다.)
 */
export function rasterize(
  image: CanvasImageSource,
  w: number,
  h: number,
  background: Background,
  pad = 0,
): ImageData {
  const canvas = document.createElement('canvas')
  canvas.width = w + 2 * pad
  canvas.height = h + 2 * pad
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas 2D 컨텍스트를 가져올 수 없습니다.')
  if (background === 'white') {
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, pad, pad, w, h)
  return ctx.getImageData(0, 0, canvas.width, canvas.height)
}
