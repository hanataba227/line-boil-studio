/**
 * 여러 장 한꺼번에 — 대기열 패널
 *
 * 모달 시트로 열려 있는 동안 메인 화면의 설정은 바꿀 수 없다 (처리 도중 설정이 바뀌는 혼란 방지).
 * 위쪽에 첫 파일로 만든 움직이는 미리보기와 현재 설정 요약을 보여 준다.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type MouseEvent, type RefObject } from 'react'
import type { ImageFile, ProcessingParams } from '../types'
import { useBatchQueue, type QueueItem } from '../hooks/useBatchQueue'
import { useVariationFrames } from '../hooks/useVariationFrames'
import { BATCH_MAX_FILES } from '../engine/batch-limits'
import { zipBatch } from '../engine/batch'
import { PLACES, findPurpose, fitPurpose, isPlace, kakaoSeconds, type PurposeId } from '../constants/purposes'
import { errorDetail } from '../utils/error-detail'
import { fileToImageFile } from '../utils/image-file'
import { downloadBlob } from '../utils/download'
import { formatBytes } from '../utils/format'
import { useT, type Messages } from '../i18n'
import { cx } from '../utils/cx'
import { Button } from './ui/Button'
import { Icon } from './ui/Icon'

/** 첫 파일 미리보기 긴 변 */
const PREVIEW_PX = 160
/** 결과가 이만큼 쌓이면 먼저 받아 두라고 안내 */
const RESULT_WARN_BYTES = 500 * 1024 * 1024

interface Props {
  params: ProcessingParams
  seed: number
  /** 현재 설정 요약 (프리셋 · 포맷 · 크기) */
  summary: string
  /** 다른 앱 안에서 열린 화면인가 */
  inApp: boolean
  /** 지금 그림에 떨지 않을 곳을 칠해 두었는가. 여기에는 들어가지 않는다고 알린다 */
  painted: boolean
  /** 닫은 뒤 포커스가 돌아갈 부품 */
  returnTo: RefObject<HTMLElement | null>
  onClose: () => void
}

function errorText(t: Messages, it: QueueItem, purpose: PurposeId | null): string {
  const e = it.error
  if (!e) return ''
  switch (e.kind) {
    case 'image':
      return e.message
    case 'sprite':
      return e.size ? t.output.spriteTooBig(e.size.width, e.size.height) : e.message
    case 'mp4':
      return purpose ? t.purpose.mp4Failed : t.app.mp4Unsupported
    case 'memory':
      return t.batch.errMemory
    default:
      return t.app.failed(errorDetail(t, e.message))
  }
}

function FramePlayer({ frames, fps, label }: { frames: ImageData[]; fps: number; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas || frames.length === 0) return
    canvas.width = frames[0].width
    canvas.height = frames[0].height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    let i = 0
    const draw = () => {
      ctx.putImageData(frames[i], 0, 0)
      i = (i + 1) % frames.length
    }
    draw()
    const id = setInterval(draw, 1000 / fps)
    return () => clearInterval(id)
  }, [frames, fps])
  return <canvas ref={ref} aria-label={label} className="max-w-full max-h-full object-contain" />
}

const STATUS_STYLE: Record<QueueItem['status'], string> = {
  queued: '',
  running: 'text-ink',
  done: 'font-semibold text-ink',
  failed: 'font-semibold text-danger',
}

export default function BatchPanel({ params, seed, summary, inApp, painted, returnTo, onClose }: Props) {
  const t = useT()
  const q = useBatchQueue(params, seed, t.uploader)
  const { items, running } = q
  const purpose = findPurpose(params)
  const place = isPlace(purpose) ? PLACES[purpose] : null
  /** 용도의 규격에 맞춘 설정. 미리보기에 쓴다 */
  const fit = useMemo(() => fitPurpose(params), [params])
  const inputRef = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)
  const [zipping, setZipping] = useState(false)

  const counts = useMemo(() => {
    const c = { queued: 0, running: 0, done: 0, failed: 0, bytes: 0 }
    for (const it of items) {
      c[it.status]++
      if (it.result) c.bytes += it.result.blob.size
    }
    return c
  }, [items])

  // ── 첫 파일 미리보기 ─────────────────────────────────
  const first = items[0]
  const [preview, setPreview] = useState<{ file: File; img: ImageFile | null } | null>(null)
  useEffect(() => {
    if (!first) {
      setPreview(null)
      return
    }
    if (preview?.file === first.file) return
    let cancelled = false
    setPreview(null)
    fileToImageFile(first.file, t.uploader)
      .then((img) => !cancelled && setPreview({ file: first.file, img }))
      .catch(() => !cancelled && setPreview({ file: first.file, img: null }))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [first?.file, t.uploader])
  const previewItems = useMemo(
    () => (preview?.img ? [{ key: 'first', params: fit, seed }] : []),
    [preview?.img, fit, seed],
  )
  const { frames } = useVariationFrames(preview?.img ?? null, fit, previewItems, PREVIEW_PX)
  const previewFrames = frames.first

  // ── 닫기 · 키보드 · 붙여넣기 ─────────────────────────────
  const requestClose = useCallback(() => {
    if ((running || counts.done > 0) && !window.confirm(t.batch.confirmClose)) return
    onClose()
  }, [running, counts.done, onClose, t])

  useEffect(() => {
    const opener = returnTo.current
    dialogRef.current?.focus()
    return () => opener?.focus({ preventScroll: true })
  }, [returnTo])

  // 누른 버튼이 사라지면(시작, 끝남, 빼기 …) 포커스를 창 안에 남긴다.
  // 빼기와 다시 만들기는 다음 줄의 같은 버튼으로, 나머지는 창 자체로 — 다른 일을 하는 버튼으로
  // 옮기면 Enter를 이어 눌렀을 때 뜻하지 않게 시작하거나 취소된다
  const focused = useRef<{ el: HTMLElement; action?: string; row: number } | null>(null)
  const rowOf = (el: Element) => {
    const row = el.closest('li')
    return row ? Array.from(row.parentElement!.children).indexOf(row) : -1
  }
  useLayoutEffect(() => {
    const last = focused.current
    if (!last || last.el.isConnected) return
    focused.current = null
    if (document.activeElement !== document.body) return
    const same = last.action
      ? Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(`[data-action="${last.action}"]`) ?? [])
      : []
    ;(same.find((b) => rowOf(b) >= last.row) ?? same[same.length - 1] ?? dialogRef.current)?.focus()
  })

  const closeRef = useRef(requestClose)
  closeRef.current = requestClose
  const addRef = useRef(q.add)
  addRef.current = q.add
  const runningRef = useRef(running)
  runningRef.current = running
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeRef.current()
      }
    }
    const onPaste = (e: ClipboardEvent) => {
      if (runningRef.current) return
      const files = Array.from(e.clipboardData?.items ?? [])
        .filter((i) => i.type.startsWith('image/'))
        .map((i) => i.getAsFile())
        .filter((f): f is File => !!f)
      if (files.length) {
        e.preventDefault()
        addRef.current(files)
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('paste', onPaste)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('paste', onPaste)
    }
  }, [])

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    if (running) return
    const files = Array.from(e.dataTransfer.files)
    if (files.length) q.add(files)
  }

  const downloadZip = async () => {
    const outputs = items.flatMap((it) => (it.status === 'done' && it.result ? [it.result] : []))
    if (outputs.length === 0) return
    setZipping(true)
    try {
      const { blob, filename } = await zipBatch(outputs)
      downloadBlob(blob, filename)
    } finally {
      setZipping(false)
    }
  }

  const finished = counts.done + counts.failed
  /** 시작과 취소는 같은 자리에 번갈아 나온다. 더블클릭의 두 번째는 받지 않는다 */
  const once = (run: () => void) => (e: MouseEvent) => {
    if (e.detail < 2) run()
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-deep/60 narrow:items-end"
      onMouseDown={(e) => {
        if (e.button || e.target !== e.currentTarget) return
        // 막지 않으면 닫힌 뒤에 브라우저가 포커스를 지운다
        e.preventDefault()
        requestClose()
      }}
      onDragOver={(e) => {
        e.preventDefault()
        if (!running) setDragging(true)
      }}
      onDragLeave={(e) => {
        if (e.target === e.currentTarget) setDragging(false)
      }}
      onDrop={onDrop}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="batch-title"
        tabIndex={-1}
        // 키를 누르고 있는 동안 다음 줄까지 이어서 눌리지 않게
        onKeyDown={(e) => e.repeat && e.key === 'Enter' && e.preventDefault()}
        onFocus={(e) => (focused.current = { el: e.target, action: e.target.dataset.action, row: rowOf(e.target) })}
        className={cx(
          'flex max-h-[85vh] w-full max-w-xl flex-col overflow-y-auto overscroll-contain rounded border border-line bg-bg text-ui outline-none narrow:h-full narrow:max-h-full narrow:max-w-none narrow:rounded-none narrow:border-0',
          dragging && 'ring-2 ring-inset ring-primary',
        )}
      >
        {/* 머리 */}
        <div className="flex items-center justify-between border-b border-line py-1 pl-5 pr-2">
          <h2 id="batch-title" className="text-list font-semibold text-ink">
            {t.batch.title}
          </h2>
          <Button look="plain" onClick={requestClose} aria-label={t.batch.close}>
            <Icon name="close" />
          </Button>
        </div>

        {/* 첫 파일 미리보기 + 지금 설정 */}
        <div className="flex gap-4 border-b border-line px-5 py-4">
          <div
            className={cx(
              'flex h-32 w-32 shrink-0 items-center justify-center overflow-hidden rounded-art bg-surface narrow:h-24 narrow:w-24',
              fit.background === 'transparent' && previewFrames && 'checker',
            )}
          >
            {previewFrames && first && (
              <FramePlayer frames={previewFrames} fps={fit.fps} label={t.batch.previewLabel(first.file.name)} />
            )}
            {!previewFrames && first && preview && !preview.img && (
              <span className="px-2 text-center text-sm">{t.batch.previewFailed}</span>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-1 text-sm">
            {first && <p className="truncate text-ink">{t.batch.previewOf(first.file.name)}</p>}
            <p>{summary}</p>
            <p>{t.batch.sameSettings}</p>
            {purpose === 'kakao' && <p>{t.purpose.kakaoHow(kakaoSeconds(params.fps))}</p>}
            {painted && <p>{t.batch.paintedSkipped}</p>}
          </div>
        </div>

        {/* 대기열 */}
        <div className="min-h-40 flex-1 overflow-y-auto px-5 low:min-h-0 low:flex-none low:overflow-visible">
          {items.length === 0 ? (
            <div className="flex h-full min-h-40 flex-col items-center justify-center gap-3 py-8 text-center">
              <p>{t.batch.empty}</p>
              <Button look="outline" onClick={() => inputRef.current?.click()}>
                {t.batch.pick}
              </Button>
            </div>
          ) : (
            <ul aria-label={t.batch.list}>
              {items.map((it) => {
                const name = it.file.name
                const pct = Math.round(it.progress * 100)
                return (
                  <li key={it.id} className="flex items-center gap-3 border-b border-line py-2 last:border-0">
                    <div className="h-11 w-11 shrink-0 overflow-hidden rounded-art bg-surface">
                      {it.thumbUrl && <img src={it.thumbUrl} alt="" className="h-full w-full object-cover" />}
                    </div>
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="truncate text-ink">{name}</p>
                      <p>
                        {it.width && it.height ? t.common.size(it.width, it.height) + t.common.sep : ''}
                        {formatBytes(it.file.size)}
                      </p>
                      {it.status === 'running' && (
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface">
                          <div className="h-full bg-ink transition-[width] duration-150" style={{ width: `${pct}%` }} />
                        </div>
                      )}
                      {it.result && (
                        <p>
                          {t.batch.result(formatBytes(it.result.blob.size))}
                          {place &&
                            (it.result.blob.size > place.maxBytes
                              ? t.common.sep + (purpose === 'x' ? t.purpose.xBig : t.purpose.big(place.name))
                              : it.result.fitted && t.common.sep + t.purpose.fitted(place.name))}
                          {it.result.solid && t.common.sep + t.purpose.solid}
                        </p>
                      )}
                      {it.status === 'failed' && <p className="mt-0.5 text-danger">{errorText(t, it, purpose)}</p>}
                    </div>
                    <span className={cx('shrink-0 text-sm', STATUS_STYLE[it.status])} data-status={it.status}>
                      {it.status === 'queued'
                        ? t.batch.queued
                        : it.status === 'running'
                          ? t.batch.running(pct)
                          : it.status === 'done'
                            ? t.batch.done
                            : t.batch.failed}
                    </span>
                    <div className="flex w-11 shrink-0 justify-center">
                      {it.status === 'queued' && !running && (
                        <Button look="plain" data-action="remove" onClick={() => q.remove(it.id)} aria-label={t.batch.remove(name)}>
                          <Icon name="close" />
                        </Button>
                      )}
                      {it.status === 'done' && it.result && (
                        <Button
                          look="plain"
                          onClick={() => downloadBlob(it.result!.blob, it.result!.filename)}
                          aria-label={t.batch.download(name)}
                        >
                          <Icon name="download" />
                        </Button>
                      )}
                      {it.status === 'failed' && (
                        <Button look="plain" data-action="retry" onClick={() => q.retry(it.id)} aria-label={t.batch.retry(name)}>
                          <Icon name="retry" />
                        </Button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {/* 아래: 추가 · 안내 · 실행 */}
        <div className="flex flex-col gap-2 border-t border-line bg-bg px-5 py-3 low:sticky low:bottom-0 low:gap-0 low:py-1">
          <div className="flex min-h-11 items-center justify-between gap-2">
            <div className="flex items-center gap-4">
              {items.length > 0 && (
                <Button
                  look="link"
                  onClick={() => inputRef.current?.click()}
                  blocked={running || items.length >= BATCH_MAX_FILES}
                >
                  {t.batch.add}
                </Button>
              )}
              {items.length > 0 && !running && (
                <Button look="link" onClick={q.clear}>
                  {t.batch.clear}
                </Button>
              )}
            </div>
            <span className="text-sm">{t.batch.count(items.length, BATCH_MAX_FILES)}</span>
          </div>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            aria-label={t.batch.fileInput}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? [])
              e.target.value = ''
              if (files.length) q.add(files)
            }}
          />
          {q.dropped > 0 && (
            <p role="status" className="text-sm">
              {t.batch.dropped(q.dropped, BATCH_MAX_FILES)}
            </p>
          )}
          {counts.bytes > RESULT_WARN_BYTES && (
            <p role="status" className="text-sm">
              {t.batch.memWarn(Math.round(counts.bytes / 1048576))}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            {/* 끝난 뒤에도 남겨 두어 완료와 실패를 읽어 준다 */}
            <span className="mr-auto text-sm" role="status">
              {(running || finished > 0) && t.batch.progress(finished, items.length)}
              {counts.failed > 0 && `${t.common.sep}${t.batch.failed} ${counts.failed}`}
            </span>
            {running ? (
              <>
                <Button key="cancel" look="outline" onClick={once(q.cancel)}>
                  {t.common.cancel}
                </Button>
              </>
            ) : (
              <>
                {counts.failed > 0 && (
                  <Button look="outline" onClick={q.retryFailed}>
                    {t.batch.retryFailed(counts.failed)}
                  </Button>
                )}
                {counts.done > 0 && (
                  // 남은 일이 없으면 받기가 가장 중요한 버튼이다
                  <Button look={counts.queued > 0 ? 'outline' : 'primary'} onClick={downloadZip} blocked={zipping}>
                    {t.batch.zip(counts.done)}
                  </Button>
                )}
                {counts.queued > 0 && (
                  <Button look="primary" onClick={once(q.start)}>
                    {finished > 0 ? t.batch.resume(counts.queued) : t.batch.start(counts.queued)}
                  </Button>
                )}
              </>
            )}
          </div>
          {inApp && counts.done > 0 && <p className="text-right text-sm">{t.get.inAppDone}</p>}
        </div>
      </div>
    </div>
  )
}
