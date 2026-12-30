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
export type LineVersion = 1 | 2

export interface ModeParams {
  /** jitter: 프레임마다 새 패턴(끊어지는 손그림 느낌) / smooth: 순환하며 흐르는 움직임 */
  style: BoilStyle
  /** 선 주변만 떨고 배경·면은 고정 */
  lineOnly: boolean
  /** 0.1–0.9, 높을수록 더 연한 선까지 움직인다 */
  lineSensitivity: number
  /**
   * 선을 찾는 방식. 1: 어두운 픽셀 전부 (예전 링크·프리셋) / 2: 선 지도 (engine/linemap.ts).
   * lineOnly가 꺼져 있으면 결과가 같으므로 읽을 때 2로 둔다 (constants/presets.ts의 lineVerOf).
   */
  lineVer: LineVersion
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

/** 크기가 정해져 있는 스티커 (utils/dpi.ts의 STICKER_BOX) */
export type StickerScale = 'line' | 'discord' | 'kakao'

/** 출력 크기: 원본 대비 배율, 긴 변 1080px까지(작으면 그대로), EXIF DPI 기준 300 DPI 환산, 또는 스티커 크기 */
export type OutputScale = 1 | 0.75 | 0.5 | 0.25 | 'long1080' | 'print300' | StickerScale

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

/** 만들어 낸 파일 하나 */
/** 올릴 곳의 한도에 맞추려고 줄인 것 */
export interface Fitted {
  /** 눈에 띄지 않는 색 차이를 줄였는가 */
  eased: boolean
  /** 크기를 줄였으면 줄인 크기 */
  size?: { width: number; height: number }
}

export interface ExportResult {
  blob: Blob
  filename: string
  format: OutputFormat
  /** 결과 파일 크기(스프라이트는 시트 전체, PNG 프레임은 한 장) */
  width: number
  height: number
  fitted?: Fitted
  /** 배경이 투명해야 하는 곳에 쓰려는데 그림에 투명한 곳이 없는가 */
  solid?: boolean
}

/** "다시 받기"로 다시 저장할 수 있게 남겨 둔 파일 */
export interface SavedFile {
  blob: Blob
  objectUrl: string
  filename: string
  /** 비교 화면에서 골라 받은 칸들. 한 장 화면에서 받았으면 빈 문자열 */
  picked: string
  /** 골라 받았을 때 만든 개수와 실패한 개수 */
  done?: number
  failed?: number
  /** 골라 받은 파일 하나하나의 크기 (바이트) */
  sizes?: number[]
  fitted?: Fitted
  /** 골라 받은 파일 가운데 한도에 맞춰 줄인 개수 */
  fittedCount?: number
  solid?: boolean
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
  /** 사용자가 넣은 그림. 샘플은 넣지 않는다 */
  imageFile: ImageFile | null
  params: ProcessingParams
  seed: number
  /** 현재 설정과 같은 기본 프리셋 (없으면 null = 직접 조절 중) */
  activePreset: PresetId | null
  /** activePreset의 세기 단계 */
  activeLevel: StrengthLevel | null
  /** 지금 그림·설정·무늬로 만든 파일. 하나라도 바뀌면 비운다 */
  file: SavedFile | null
  isProcessing: boolean
  /** 0–1, 생성 중이 아닐 때는 null */
  progress: number | null
}
