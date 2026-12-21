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
  // sigma = size / 6 (표준 공식: 커널 크기의 약 1/6)
  return kernelFromSigma(Math.floor(size / 2), size / 6.0)
}

/**
 * sigma로 1D 가우시안 커널 생성 (반지름 ceil(3σ), 최소 1, 정규화 포함)
 */
export function createGaussianKernelBySigma(sigma: number): number[] {
  if (!(sigma > 0)) {
    throw new Error(`createGaussianKernelBySigma: sigma(${sigma}) must be positive`)
  }
  return kernelFromSigma(Math.max(1, Math.ceil(3 * sigma)), sigma)
}

function kernelFromSigma(half: number, sigma: number): number[] {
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
 * 블러 비율 → sigma (격자 칸 단위)
 *
 * 기본은 짧은 변 × 비율 / 6 이다. 격자가 작으면 이 값이 1칸보다 작아
 * 비율이 달라도 결과가 같아지므로, 비율에 비례하는 최솟값(0.4 + 5 × 비율)을 둔다.
 * 0.02일 때 0.5로, 예전 최소 커널(3칸)과 같은 세기다.
 */
export function blurSigma(width: number, height: number, blurRatio: number): number {
  return Math.max((Math.min(width, height) * blurRatio) / 6, 0.4 + 5 * blurRatio)
}

/**
 * Float32Array에 가우시안 블러 적용 (separable 2-pass)
 *
 * @param data      입력 데이터 (width * height)
 * @param width     데이터 너비
 * @param height    데이터 높이
 * @param blurRatio 블러 비율 (0.01–0.20); sigma는 blurSigma 참고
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

  const kernel = createGaussianKernelBySigma(blurSigma(width, height, blurRatio))
  const half = Math.floor(kernel.length / 2)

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
