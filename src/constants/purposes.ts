import type { ProcessingParams } from '../types'
import { isSticker } from '../utils/dpi'
import { PARAM_LIMITS } from './presets'

export type PurposeId = 'default' | 'x' | 'instagram' | 'reels' | 'line' | 'discord' | 'kakao' | 'editor'

/** 용도가 정하는 값. 배경과 여백은 건드리지 않는다 */
type PurposeParams = Pick<ProcessingParams, 'outputFormat' | 'canvasRatio' | 'canvasFit' | 'canvasSize' | 'outputScale'>

/** 지금 쓰이지 않는 값도 함께 정한다. 예전에 고른 자르기나 배율이 남아 있다가 비율을 바꿀 때 튀어나오지 않게 */
const purpose = (
  id: PurposeId,
  outputFormat: PurposeParams['outputFormat'],
  canvasRatio: PurposeParams['canvasRatio'] = 'original',
  outputScale: PurposeParams['outputScale'] = 1,
  canvasSize: PurposeParams['canvasSize'] = 'sns',
) => ({
  id,
  params: { outputFormat, canvasRatio, outputScale, canvasFit: 'pad', canvasSize } satisfies PurposeParams,
})

/** "어디에 쓸까요?" — 이름과 안내는 i18n(t.purpose) */
export const PURPOSES = [
  purpose('default', 'GIF'),
  purpose('x', 'GIF', 'original', 'long1080'),
  purpose('instagram', 'MP4', '4:5'),
  purpose('reels', 'MP4', '9:16'),
  purpose('line', 'APNG', 'original', 'line'),
  purpose('discord', 'APNG', '1:1', 'discord', 'image'),
  purpose('kakao', 'PNG_SEQ', '1:1', 'kakao', 'image'),
  purpose('editor', 'PNG_SEQ'),
]

/** 지금 설정과 맞는 용도. 저장하지 않고 늘 비교해서 구하며, 효력이 없는 값은 보지 않는다 */
export function findPurpose(p: ProcessingParams): PurposeId | null {
  const framed = p.canvasRatio !== 'original'
  const found = PURPOSES.find(
    ({ params: q }) =>
      p.outputFormat === q.outputFormat &&
      p.canvasRatio === q.canvasRatio &&
      (!framed || (p.canvasFit === q.canvasFit && p.canvasSize === q.canvasSize)) &&
      ((framed && p.canvasSize === 'sns') || p.outputScale === q.outputScale),
  )
  return found?.id ?? null
}

/** LINE은 한 번 재생이 1, 2, 3, 4초 가운데 하나이고, 반복까지 합쳐 4초를 넘지 않고, 5~20장이어야 한다 */
export const LINE_SECONDS = 4
const LINE_FRAMES = { min: 5, max: 20 }

/** 고른 속도에 가장 가깝게, 4초를 다 쓰는 장수와 반복 횟수 */
export function lineTiming(speed: number): { fps: number; frameCount: number; loops: number } {
  const fps = Math.min(LINE_FRAMES.max, Math.max(2, Math.round(speed)))
  const seconds = [1, 2].find((s) => fps * s >= LINE_FRAMES.min) ?? LINE_SECONDS
  return { fps, frameCount: fps * seconds, loops: LINE_SECONDS / seconds }
}

const DISCORD_SECONDS = 5

/**
 * 카카오는 카카오 WebP Animator로 만든 파일만 받으므로, 거기에 넣을 PNG를 준다.
 * 도구가 24장까지 받아 4번 반복하고, 장면 시간은 0.01초 단위로 0.05초부터 적을 수 있다
 */
const KAKAO_FPS = 20

/** WebP Animator에 적을 장면 시간 (초) */
export const kakaoSeconds = (fps: number) => Math.round(100 / Math.min(KAKAO_FPS, fps)) / 100

/** PNG 묶음은 다른 프로그램에서 속도를 맞춰야 하므로 이름에 적는다. 카카오는 장면 시간, 나머지는 fps */
export function speedTag(p: ProcessingParams): string {
  if (p.outputFormat !== 'PNG_SEQ') return ''
  return findPurpose(p) === 'kakao' ? `_${kakaoSeconds(p.fps)}s` : `_${p.fps}fps`
}

/** 배경이 투명해야 하는 용도인가 */
export const needsClear = (id: PurposeId | null) => id === 'line' || id === 'kakao'

/**
 * 스티커에서 쓰는 움직이는 거리. 떨림은 그림 크기에 비례해서, 270px에서는 약한 떨림이 0.2px밖에 움직이지 않는다.
 * 약할수록 더 많이 키우고 가장 센 것은 그대로 둔다. 모두 똑같이 키우면 센 떨림에서 그림이 뭉개진다
 */
export function stickerStrength(strength: number): number {
  const { max } = PARAM_LIMITS.strength
  return max * Math.sqrt(strength / max)
}

/**
 * 용도의 규격에 맞춘 설정. 미리보기와 만들기에만 쓰고 저장하지는 않는다.
 * 그래서 다른 용도로 돌아가면 고른 떨림과 배경이 그대로 있다.
 * 맞춘 설정을 다시 넣으면 세기가 또 커진다. exportAnimation은 스스로 맞추므로 고른 설정을 넘긴다.
 */
export function fitPurpose(p: ProcessingParams): ProcessingParams {
  const id = findPurpose(p)
  if (id === null || !isSticker(p.outputScale)) return p
  // 256색은 한도를 넘을 때만 쓴다
  const sticker = { ...p, strength: stickerStrength(p.strength), background: 'transparent', apngCompact: false } as const
  if (id === 'discord') return { ...sticker, fps: Math.max(p.fps, Math.ceil(p.frameCount / DISCORD_SECONDS)) }
  if (id === 'kakao') {
    // 3장이면 4번 반복해도 금방 끝난다. 한 번이 1초는 되게 한다
    const fps = Math.min(KAKAO_FPS, p.fps)
    return { ...sticker, fps, frameCount: Math.max(p.frameCount, Math.round(fps)) }
  }
  const { fps, frameCount } = lineTiming(p.fps)
  return { ...sticker, fps, frameCount }
}

/**
 * X에 올릴 수 있는 GIF 크기. 15MB는 개발자 문서, 5MB(앱)는 도움말에서 확인했다.
 * 1MB를 어떻게 세는지 적혀 있지 않아 작은 쪽으로 둔다
 */
export const X_APP_BYTES = 5_000_000
export const X_MAX_BYTES = 15_000_000

/** 올릴 곳의 이름과 파일 하나의 한도 (바이트) */
export const PLACES = {
  x: { name: 'X', maxBytes: X_APP_BYTES },
  line: { name: 'LINE', maxBytes: 1_000_000 },
  discord: { name: 'Discord', maxBytes: 512_000 },
} as const
export type PlaceId = keyof typeof PLACES
export const isPlace = (id: PurposeId | null): id is PlaceId => id !== null && id in PLACES

/** 이 설정으로 만든 파일을 맞춰야 할 크기 (바이트). 없으면 줄이지 않는다 */
export function byteLimit(p: ProcessingParams): number | undefined {
  const id = findPurpose(p)
  return isPlace(id) ? PLACES[id].maxBytes : undefined
}
