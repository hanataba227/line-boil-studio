/**
 * 가우시안 블러 커널 모듈
 *
 * 1D separable convolution (행→열 2-pass) 방식으로 Float32Array에 가우시안 블러를 적용한다.
 * 경계 처리: clamp (경계 픽셀 반복).
 */

/**
 * 1D 가우시안 커널 생성 (정규화 포함)
 * @param size 커널 크기 (홀수)
 */
export function createGaussianKernel(size: number): number[] {
  if (size < 1) {
    throw new Error(`createGaussianKernel: size(${size}) must be >= 1`)
  }
  if (size % 2 === 0) {
    throw new Error(`createGaussianKernel: size(${size}) must be odd`)
  }

  const half = Math.floor(size / 2)
  // sigma = size / 6 (표준 공식: 커널 크기의 약 1/6)
  const sigma = size / 6.0
  const sigma2 = 2 * sigma * sigma

  const kernel: number[] = []
  let sum = 0

  for (let i = -half; i <= half; i++) {
    const val = Math.exp(-(i * i) / sigma2)
    kernel.push(val)
    sum += val
  }

  // 정규화
  return kernel.map((v) => v / sum)
}

/**
 * Float32Array에 가우시안 블러 적용 (separable 2-pass)
 *
 * @param data      입력 데이터 (width * height)
 * @param width     데이터 너비
 * @param height    데이터 높이
 * @param blurRatio 블러 비율 (0.01–0.20); kernelSize = max(3, round(min(w,h) * blurRatio))
 * @returns         블러 적용된 Float32Array (새 배열)
 */
export function applyGaussianBlur(
  data: Float32Array,
  width: number,
  height: number,
  blurRatio: number,
): Float32Array {
  if (width <= 0 || height <= 0) {
    throw new Error(`applyGaussianBlur: width(${width}), height(${height}) must be positive`)
  }
  if (blurRatio <= 0) {
    throw new Error(`applyGaussianBlur: blurRatio(${blurRatio}) must be positive`)
  }

  // kernelSize 계산 및 홀수 보정
  let kernelSize = Math.max(3, Math.round(Math.min(width, height) * blurRatio))
  if (kernelSize % 2 === 0) {
    kernelSize += 1
  }

  const kernel = createGaussianKernel(kernelSize)
  const half = Math.floor(kernelSize / 2)

  // Pass 1: 수평 방향 (행)
  const hBlurred = new Float32Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let acc = 0
      for (let k = -half; k <= half; k++) {
        // clamp
        const sx = Math.max(0, Math.min(width - 1, x + k))
        acc += data[y * width + sx] * kernel[k + half]
      }
      hBlurred[y * width + x] = acc
    }
  }

  // Pass 2: 수직 방향 (열)
  const result = new Float32Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let acc = 0
      for (let k = -half; k <= half; k++) {
        // clamp
        const sy = Math.max(0, Math.min(height - 1, y + k))
        acc += hBlurred[sy * width + x] * kernel[k + half]
      }
      result[y * width + x] = acc
    }
  }

  return result
}

/**
 * sigma로 1D 가우시안 커널 생성 (반지름 ceil(3σ), 최소 1, 정규화 포함)
 */
export function createGaussianKernelBySigma(sigma: number): number[] {
  if (!(sigma > 0)) {
    throw new Error(`createGaussianKernelBySigma: sigma(${sigma}) must be positive`)
  }
  const half = Math.max(1, Math.ceil(3 * sigma))
  const kernel: number[] = []
  for (let i = -half; i <= half; i++) kernel.push(Math.exp(-(i * i) / (2 * sigma * sigma)))
  const sum = kernel.reduce((a, b) => a + b, 0)
  return kernel.map((v) => v / sum)
}

/**
 * 가장자리를 채우지 않는 블러 — 사방으로 커널 반지름만큼 넓은 입력을 받아 가운데 w×h만 돌려준다.
 * 가장자리 값을 반복하는 방식과 달리 모든 칸이 같은 만큼 부드러워진다.
 */
export function blurInner(data: Float32Array, w: number, h: number, kernel: number[]): Float32Array {
  const pad = kernel.length - 1
  const W = w + pad
  const H = h + pad
  if (data.length !== W * H) throw new Error(`blurInner: 입력 길이(${data.length})가 ${W}×${H}와 다릅니다`)
  const rows = new Float32Array(w * H)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < w; x++) {
      let acc = 0
      for (let k = 0; k < kernel.length; k++) acc += data[y * W + x + k] * kernel[k]
      rows[y * w + x] = acc
    }
  }
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let acc = 0
      for (let k = 0; k < kernel.length; k++) acc += rows[(y + k) * w + x] * kernel[k]
      out[y * w + x] = acc
    }
  }
  return out
}
