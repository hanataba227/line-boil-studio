import type { SavedFile } from '../types'
import type { Messages } from '../i18n'
import { X_APP_BYTES, X_MAX_BYTES } from '../constants/purposes'
import { formatBytes } from './format'

export type Made = Pick<SavedFile, 'blob' | 'done' | 'failed' | 'sizes' | 'fitted' | 'fittedCount'>

interface Options {
  /** X에 올리려고 만들었는가 */
  forX: boolean
  /** 그림 장수를 더 줄일 수 있는가 */
  fewer: boolean
  mp4: boolean
  /** 다른 앱 안에서 열린 화면인가 */
  inApp: boolean
}

/** 다 만든 뒤의 문장. 앱 안이거나, X에 맞춰 줄였거나, 줄여도 크면 그 이야기를 덧붙인다 */
export function doneText(file: Made, t: Messages, o: Options): string {
  const text = file.done === undefined ? t.get.done(formatBytes(file.blob.size)) : t.compare.saved(file.done, file.failed ?? 0)
  const add = (more: string) => `${text.replace(/[.。]$/, '')}${t.lang === 'ja' ? '。' : '. '}${more}`
  // 저장이 안 됐을 수 있다는 말이 용량보다 먼저다. 둘을 함께 쓰면 너무 길다
  if (o.inApp) return add(t.get.inAppDone)
  if (!o.forX) return text
  // ZIP은 묶음 크기가 아니라 안에 든 파일 크기로 판단한다
  const sizes = file.sizes ?? [file.blob.size]
  const big = sizes.filter((s) => s > X_APP_BYTES).length
  if (big === 0) {
    if (sizes.length > 1) return file.fittedCount ? add(t.purpose.xSomeFitted(file.fittedCount)) : text
    if (!file.fitted) return text
    const { size } = file.fitted
    return add(size ? t.purpose.xResized(t.common.size(size.width, size.height)) : t.purpose.xEased)
  }
  const more =
    sizes.length > 1
      ? t.purpose.xSomeBig(big)
      : `${sizes[0] > X_MAX_BYTES ? t.purpose.xMax : t.purpose.xApp} ${t.purpose.xSmaller(o.fewer, o.mp4)}`
  return add(more)
}
