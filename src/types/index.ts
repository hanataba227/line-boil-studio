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

export type CalcVersion = 1 | 2

export interface ModeParams {
  /** jitter: 프레임마다 새 패턴(끊어지는 손그림 느낌) / smooth: 순환하며 흐르는 움직임 */
  style: BoilStyle
  /** 어두운 선 주변만 떨고 배경·면은 고정 */
  lineOnly: boolean
  /** 0.1–0.9, 높을수록 더 밝은 픽셀까지 선으로 판단 */
  lineSensitivity: number
  /**
   * 세기 계산 방식 (engine/spec.ts). 1: 예전 링크·프리셋 / 2: 그림 크기와 상관없이 같은 세기.
   * 저장된 값에 없으면 1이다. 슬라이더 값이 아니므로 PARAM_LIMITS에 넣지 않는다.
   */
  calc: CalcVersion
}

/** 애니메이션(GIF·APNG·MP4) 또는 프레임 소재(PNG 프레임 ZIP·스프라이트 시트) */
export type OutputFormat = 'GIF' | 'APNG' | 'MP4' | 'PNG_SEQ' | 'SPRITE'

/** 스프라이트 시트 배치: 격자(정사각형에 가깝게) / 가로 한 줄 */
export type SpriteLayout = 'grid' | 'row'

/** 출력 크기: 원본 대비 배율, 또는 EXIF DPI 기준 300 DPI 환산 */
export type OutputScale = 1 | 0.75 | 0.5 | 0.25 | 'print300'

export type Background = 'white' | 'transparent' | 'color'

/** 캔버스 비율 (original: 그림 비율 그대로) */
export type CanvasRatio = 'original' | '1:1' | '4:5' | '3:4' | '9:16' | '16:9'

/** 비율이 다를 때: 여백 채우기 / 가운데 기준으로 꽉 채워 자르기 */
export type CanvasFit = 'pad' | 'crop'

/** 비율을 골랐을 때 크기: SNS 권장 크기 / 그림 해상도(outputScale 적용) */
export type CanvasSize = 'sns' | 'image'

export interface OutputParams {
  outputFormat: OutputFormat
  outputScale: OutputScale
  background: Background
  /** background가 'color'일 때의 색 (#rrggbb) */
  backgroundColor: string
  canvasRatio: CanvasRatio
  canvasFit: CanvasFit
  canvasSize: CanvasSize
  /** 가장자리 여백 (원본 px, 0–128). 자르기에서는 쓰지 않는다 */
  padding: number
  /** APNG를 256색으로 줄여 용량 절감 */
  apngCompact: boolean
  /** 스프라이트 시트 배치 */
  spriteLayout: SpriteLayout
}

export type ProcessingParams = EffectParams & ModeParams & OutputParams

export interface GIFResult {
  blob: Blob
  objectUrl: string
  filename: string
  format: OutputFormat
  /** 결과 파일 크기(스프라이트는 시트 전체, PNG 프레임은 한 장) */
  width: number
  height: number
  /** 결과 자체를 화면에 못 보여 줄 때(ZIP) 대신 보여 줄 첫 프레임 */
  previewUrl?: string
}

/** 프리셋에 담기는 값: 효과 + 떨림 방식. 출력 설정은 담지 않는다 */
export type PresetParams = EffectParams & ModeParams

export type PresetId = 'subtle' | 'soft' | 'bold' | 'line-only' | 'flow' | 'text' | 'rough'

/** 기본 프리셋의 세기 단계 */
export type StrengthLevel = 'low' | 'mid' | 'high'

/** 기본 프리셋 — 이름·설명은 i18n(t.presets[id]) */
export interface Preset {
  id: PresetId
  /** 프리셋을 고르면 적용되는 추천 단계의 값 */
  params: PresetParams
  recommended: StrengthLevel
  levels: Record<StrengthLevel, PresetParams>
}

export interface SavedPreset {
  id: string
  name: string
  params: PresetParams
  createdAt: number
}

export interface AppState {
  imageFile: ImageFile | null
  params: ProcessingParams
  seed: number
  /** 현재 설정과 같은 기본 프리셋 (없으면 null = 직접 조절 중) */
  activePreset: PresetId | null
  /** activePreset의 세기 단계 */
  activeLevel: StrengthLevel | null
  gifResult: GIFResult | null
  isProcessing: boolean
  /** 0–1, 생성 중이 아닐 때는 null */
  progress: number | null
}
