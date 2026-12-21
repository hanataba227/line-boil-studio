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

export type OutputFormat = 'GIF' | 'APNG'

/** 출력 크기: 원본 대비 배율, 또는 EXIF DPI 기준 300 DPI 환산 */
export type OutputScale = 1 | 0.75 | 0.5 | 0.25 | 'print300'

export type Background = 'white' | 'transparent'

export interface OutputParams {
  outputFormat: OutputFormat
  outputScale: OutputScale
  background: Background
}

export type ProcessingParams = EffectParams & OutputParams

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
