import type { ProcessingParams } from '../types'

export type PurposeId = 'default' | 'x' | 'instagram' | 'reels' | 'editor'

/** 용도가 정하는 값. 배경과 여백은 건드리지 않는다 */
type PurposeParams = Pick<ProcessingParams, 'outputFormat' | 'canvasRatio' | 'canvasFit' | 'canvasSize' | 'outputScale'>

/** 지금 쓰이지 않는 값도 함께 정한다. 예전에 고른 자르기나 배율이 남아 있다가 비율을 바꿀 때 튀어나오지 않게 */
const purpose = (
  id: PurposeId,
  outputFormat: PurposeParams['outputFormat'],
  canvasRatio: PurposeParams['canvasRatio'] = 'original',
  outputScale: PurposeParams['outputScale'] = 1,
) => ({
  id,
  params: { outputFormat, canvasRatio, outputScale, canvasFit: 'pad', canvasSize: 'sns' } satisfies PurposeParams,
})

/** "어디에 쓸까요?" — 이름과 안내는 i18n(t.purpose) */
export const PURPOSES = [
  purpose('default', 'GIF'),
  purpose('x', 'GIF', 'original', 'long1080'),
  purpose('instagram', 'MP4', '4:5'),
  purpose('reels', 'MP4', '9:16'),
  purpose('editor', 'PNG_SEQ'),
]

/** 지금 설정과 맞는 용도. 저장하지 않고 늘 비교해서 구하며, 효력이 없는 값은 보지 않는다 */
export function findPurpose(p: ProcessingParams): PurposeId | null {
  const framed = p.canvasRatio !== 'original'
  const found = PURPOSES.find(
    ({ params: q }) =>
      p.outputFormat === q.outputFormat &&
      p.canvasRatio === q.canvasRatio &&
      (framed ? p.canvasFit === q.canvasFit && p.canvasSize === q.canvasSize : p.outputScale === q.outputScale),
  )
  return found?.id ?? null
}

/**
 * X에 올릴 수 있는 GIF 크기. 15MB는 개발자 문서, 5MB(앱)는 도움말에서 확인했다.
 * 1MB를 어떻게 세는지 적혀 있지 않아 작은 쪽으로 둔다
 */
export const X_APP_BYTES = 5_000_000
export const X_MAX_BYTES = 15_000_000

/** 이 설정으로 만든 파일을 맞춰야 할 크기 (바이트). 없으면 줄이지 않는다 */
export const byteLimit = (p: ProcessingParams): number | undefined => (findPurpose(p) === 'x' ? X_APP_BYTES : undefined)
