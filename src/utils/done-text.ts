import type { SavedFile } from '../types'
import type { Messages } from '../i18n'
import { PLACES, X_MAX_BYTES, type PlaceId } from '../constants/purposes'
import { formatBytes } from './format'

export type Made = Pick<SavedFile, 'blob' | 'done' | 'failed' | 'sizes' | 'fitted' | 'fittedCount' | 'solid'>

interface Options {
  /** 어디에 올리려고 만들었는가. 한도가 없는 곳이면 null */
  place: PlaceId | null
  /** 카카오용이면 WebP Animator에 적을 장면 시간. 칸마다 다르면 mixed */
  kakao?: number | 'mixed'
  /** 그림 장수를 더 줄일 수 있는가 */
  fewer: boolean
  mp4: boolean
  /** 다른 앱 안에서 열린 화면인가 */
  inApp: boolean
}

/** 다 만든 뒤의 문장. 앱 안이거나, 올릴 곳에 맞지 않거나, 맞춰서 줄였으면 그 이야기를 하나만 덧붙인다 */
export function doneText(file: Made, t: Messages, o: Options): string {
  const text = file.done === undefined ? t.get.done(formatBytes(file.blob.size)) : t.compare.saved(file.done, file.failed ?? 0)
  const stop = t.lang === 'ja' ? '。' : '. '
  const add = (more: string) => `${text.replace(/[.。]$/, '')}${stop}${more}`
  // 저장이 안 됐을 수 있다는 말이 용량보다 먼저다. 둘을 함께 쓰면 너무 길다
  if (o.inApp) return add(t.get.inAppDone)
  if (file.solid) return add(t.purpose.needsClear)
  if (o.kakao) return add(t.purpose.kakaoHow(o.kakao))
  if (!o.place) return text
  const { name, maxBytes } = PLACES[o.place]
  // ZIP은 묶음 크기가 아니라 안에 든 파일 크기로 판단한다
  const sizes = file.sizes ?? [file.blob.size]
  const big = sizes.filter((s) => s > maxBytes).length
  if (big > 0) {
    if (o.place !== 'x') return add(sizes.length > 1 ? t.purpose.someBig(name, big) : t.purpose.big(name) + stop + t.purpose.simpler)
    if (sizes.length > 1) return add(t.purpose.xSomeBig(big))
    return add(`${sizes[0] > X_MAX_BYTES ? t.purpose.xMax : t.purpose.xApp} ${t.purpose.xSmaller(o.fewer, o.mp4)}`)
  }
  if (sizes.length > 1) return file.fittedCount ? add(t.purpose.someFitted(name, file.fittedCount)) : text
  if (!file.fitted) return text
  const { size } = file.fitted
  return add(size ? t.purpose.resized(name, t.common.size(size.width, size.height)) : t.purpose.eased(name))
}
