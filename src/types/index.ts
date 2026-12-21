export interface ImageFile {
  name: string
  width: number
  height: number
  dpi: number | null
  dataUrl: string
  format: 'PNG' | 'JPG' | 'WebP'
}

/** 떨림 효과 자체를 결정하는 파라미터 (프리셋에 저장되는 값) */
export interface EffectParams {
  frameCount: number // 2–12
  fps: number // 1–24
  strength: number // 0.1–5.0
  scale: number // 4–64
  blurRatio: number // 0.01–0.20
}

/** 떨림 방식·적용 범위 (프리셋과 별개로 유지) */
export type BoilStyle = 'jitter' | 'smooth'

export interface ModeParams {
  /** jitter: 프레임마다 새 패턴(끊어지는 손그림 느낌) / smooth: 순환하며 흐르는 움직임 */
  style: BoilStyle
  /** 어두운 선 주변만 떨고 배경·면은 고정 */
  lineOnly: boolean
  /** 0.1–0.9, 높을수록 더 밝은 픽셀까지 선으로 판단 */
  lineSensitivity: number
}

export type OutputFormat = 'GIF' | 'APNG' | 'MP4'

/** 출력 크기: 원본 대비 배율, 또는 EXIF DPI 기준 300 DPI 환산 */
export type OutputScale = 1 | 0.75 | 0.5 | 0.25 | 'print300'

export type Background = 'white' | 'transparent'

export interface OutputParams {
  outputFormat: OutputFormat
  outputScale: OutputScale
  background: Background
  /** 가장자리 여백 (원본 px, 0–128) */
  padding: number
  /** APNG를 256색으로 줄여 용량 절감 */
  apngCompact: boolean
}

export type ProcessingParams = EffectParams & ModeParams & OutputParams

export interface GIFResult {
  blob: Blob
  objectUrl: string
  filename: string
  format: OutputFormat
  width: number
  height: number
}

export type PresetName = 'Subtle' | 'Soft' | 'Bold' | 'Custom'

export interface Preset {
  name: PresetName
  label: string
  params: EffectParams
}

export interface SavedPreset {
  id: string
  name: string
  params: EffectParams
  createdAt: number
}

export interface AppState {
  imageFile: ImageFile | null
  params: ProcessingParams
  seed: number
  activePreset: PresetName
  gifResult: GIFResult | null
  isProcessing: boolean
  /** 0–1, 생성 중이 아닐 때는 null */
  progress: number | null
}
