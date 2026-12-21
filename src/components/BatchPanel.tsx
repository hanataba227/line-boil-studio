/**
 * 여러 장 한꺼번에 — 대기열 패널 (B1–B10)
 *
 * 모달 시트로 열려 있는 동안 메인 화면의 설정은 바꿀 수 없다 (처리 도중 설정이 바뀌는 혼란 방지).
 * 위쪽에 첫 파일로 만든 움직이는 미리보기와 현재 설정 요약을 보여 준다.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import type { ImageFile, ProcessingParams } from '../types'
import { useBatchQueue, type QueueItem } from '../hooks/useBatchQueue'
import { useVariationFrames } from '../hooks/useVariationFrames'
import { BATCH_MAX_FILES } from '../engine/batch-limits'
import { zipBatch } from '../engine/batch'
import { fileToImageFile } from '../utils/image-file'
import { downloadBlob } from '../utils/download'
import { formatBytes } from '../utils/format'
import { useT, type Messages } from '../i18n'
import { CHECKER_STYLE } from './checker'

/** 첫 파일 미리보기 긴 변 */
const PREVIEW_PX = 160
/** 결과가 이만큼 쌓이면 먼저 받아 두라고 안내 */
const RESULT_WARN_BYTES = 500 * 1024 * 1024

interface Props {
  params: ProcessingParams
  seed: number
  /** 현재 설정 요약 (프리셋 · 포맷 · 크기) */
  summary: string
  onClose: () => void
}

function errorText(t: Messages, it: QueueItem): string {
  const e = it.error
  if (!e) return ''
  switch (e.kind) {
    case 'image':
      return e.message
    case 'sprite':
      return e.size ? t.output.spriteTooBig(e.size.width, e.size.height) : e.message
    case 'mp4':
      return t.app.mp4Unsupported
    case 'memory':
      return t.batch.errMemory
    default:
      return t.batch.errUnknown(e.message)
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
  queued: 'text-ink-muted bg-surface-sunken',
  running: 'text-ink-secondary bg-surface-strong',
  done: 'text-brand bg-brand-subtle',
  failed: 'text-danger bg-danger-subtle',
}

export default function BatchPanel({ params, seed, summary, onClose }: Props) {
  const t = useT()
  const q = useBatchQueue(params, seed, t.uploader)
  const { items, running } = q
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

  // ── 첫 파일 미리보기 (B9) ─────────────────────────────────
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
    () => (preview?.img ? [{ key: 'first', params, seed }] : []),
    [preview?.img, params, seed],
  )
  const { frames } = useVariationFrames(preview?.img ?? null, params.background, params.padding, previewItems, PREVIEW_PX)
  const previewFrames = frames.first

  // ── 닫기 · 키보드 · 붙여넣기 ─────────────────────────────
  const requestClose = useCallback(() => {
    if ((running || counts.done > 0) && !window.confirm(t.batch.confirmClose)) return
    onClose()
  }, [running, counts.done, onClose, t])

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    dialogRef.current?.focus()
    return () => opener?.focus?.()
  }, [])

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

  return (
    <div
      className="fixed inset-0 z-40 flex items-end md:items-center justify-center bg-surface-inverse/40"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) requestClose()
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
        className={[
          'bg-surface w-full h-full md:h-auto md:max-h-[85vh] md:max-w-xl md:rounded-2xl shadow-xl flex flex-col focus:outline-none',
          dragging ? 'ring-2 ring-brand' : '',
        ].join(' ')}
      >
        {/* 머리 */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-line">
          <h2 id="batch-title" className="text-sm font-semibold text-ink-strong">
            {t.batch.title}
          </h2>
          <button
            type="button"
            onClick={requestClose}
            aria-label={t.batch.close}
            className="w-8 h-8 rounded-md text-ink-muted hover:bg-surface-hover cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* 첫 파일 미리보기 + 현재 설정 */}
        <div className="flex gap-3 px-4 py-3 border-b border-line">
          <div
            className="w-24 h-24 md:w-32 md:h-32 shrink-0 rounded-lg border border-line bg-surface-muted flex items-center justify-center overflow-hidden"
            style={params.background === 'transparent' ? CHECKER_STYLE : undefined}
          >
            {previewFrames && first && (
              <FramePlayer frames={previewFrames} fps={params.fps} label={t.batch.previewLabel(first.file.name)} />
            )}
            {!previewFrames && first && preview && !preview.img && (
              <span className="text-micro text-ink-subtle text-center px-1">{t.batch.previewFailed}</span>
            )}
            {!previewFrames && first && (!preview || preview.img) && (
              <span className="w-full h-full bg-surface-strong animate-pulse" aria-hidden />
            )}
          </div>
          <div className="min-w-0 flex flex-col gap-1 text-xs">
            {first && <p className="text-ink-strong truncate">{t.batch.previewOf(first.file.name)}</p>}
            <p className="text-ink-secondary">{summary}</p>
            <p className="text-micro text-ink-subtle">{t.batch.sameSettings}</p>
          </div>
        </div>

        {/* 대기열 */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4">
          {items.length === 0 ? (
            <div className="h-full min-h-40 flex flex-col items-center justify-center gap-3 py-8 text-center">
              <p className="text-xs text-ink-muted">{t.batch.empty}</p>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="rounded-lg border border-brand text-brand px-3 py-1.5 text-xs font-semibold hover:bg-brand-subtle cursor-pointer"
              >
                {t.batch.pick}
              </button>
            </div>
          ) : (
            <ul aria-label={t.batch.list} className="divide-y divide-line">
              {items.map((it) => {
                const name = it.file.name
                const pct = Math.round(it.progress * 100)
                return (
                  <li key={it.id} className="flex items-center gap-3 py-2">
                    <div className="w-10 h-10 shrink-0 rounded bg-surface-sunken overflow-hidden">
                      {it.thumbUrl && <img src={it.thumbUrl} alt="" className="w-full h-full object-cover" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-ink-strong truncate">{name}</p>
                      <p className="text-micro text-ink-subtle">
                        {it.width && it.height ? `${it.width}×${it.height} · ` : ''}
                        {formatBytes(it.file.size)}
                      </p>
                      {it.status === 'running' && (
                        <div className="mt-1 h-1 rounded-full bg-surface-strong overflow-hidden">
                          <div className="h-full bg-brand transition-[width] duration-150" style={{ width: `${pct}%` }} />
                        </div>
                      )}
                      {it.status === 'failed' && <p className="text-micro text-danger mt-0.5">{errorText(t, it)}</p>}
                    </div>
                    <span
                      className={`shrink-0 text-micro font-semibold px-1.5 py-0.5 rounded ${STATUS_STYLE[it.status]}`}
                      data-status={it.status}
                    >
                      {it.status === 'queued'
                        ? t.batch.queued
                        : it.status === 'running'
                          ? t.batch.running(pct)
                          : it.status === 'done'
                            ? t.batch.done
                            : t.batch.failed}
                    </span>
                    <div className="w-8 shrink-0 flex justify-center">
                      {it.status === 'queued' && !running && (
                        <button
                          type="button"
                          onClick={() => q.remove(it.id)}
                          aria-label={t.batch.remove(name)}
                          className="w-7 h-7 rounded text-ink-muted hover:bg-surface-hover cursor-pointer"
                        >
                          ✕
                        </button>
                      )}
                      {it.status === 'done' && it.result && (
                        <button
                          type="button"
                          onClick={() => downloadBlob(it.result!.blob, it.result!.filename)}
                          aria-label={t.batch.download(name)}
                          className="w-7 h-7 rounded text-brand hover:bg-brand-subtle cursor-pointer"
                        >
                          ⬇
                        </button>
                      )}
                      {it.status === 'failed' && (
                        <button
                          type="button"
                          onClick={() => q.retry(it.id)}
                          aria-label={t.batch.retry(name)}
                          className="w-7 h-7 rounded text-ink-muted hover:bg-surface-hover cursor-pointer"
                        >
                          ↻
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {/* 아래: 추가 · 안내 · 실행 */}
        <div className="border-t border-line px-4 py-3 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  disabled={running || items.length >= BATCH_MAX_FILES}
                  className="text-caption text-ink-muted hover:text-brand cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {t.batch.add}
                </button>
              )}
              {items.length > 0 && !running && (
                <button
                  type="button"
                  onClick={q.clear}
                  className="text-caption text-ink-muted hover:text-danger cursor-pointer"
                >
                  {t.batch.clear}
                </button>
              )}
            </div>
            <span className="text-caption text-ink-subtle">{t.batch.count(items.length, BATCH_MAX_FILES)}</span>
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
            <p role="status" className="text-micro text-warning">
              {t.batch.dropped(q.dropped, BATCH_MAX_FILES)}
            </p>
          )}
          {counts.bytes > RESULT_WARN_BYTES && (
            <p role="status" className="text-micro text-warning">
              {t.batch.memWarn(Math.round(counts.bytes / 1048576))}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            {running ? (
              <>
                <span className="text-caption text-ink-muted mr-auto" role="status">
                  {t.batch.progress(finished, items.length)}
                </span>
                <button
                  type="button"
                  onClick={q.cancel}
                  className="rounded-lg border border-line-strong px-3 py-2 text-xs font-semibold text-ink-secondary bg-surface hover:bg-surface-sunken cursor-pointer"
                >
                  {t.batch.cancel}
                </button>
              </>
            ) : (
              <>
                {counts.failed > 0 && (
                  <button
                    type="button"
                    onClick={q.retryFailed}
                    className="rounded-lg border border-line-strong px-3 py-2 text-xs font-semibold text-ink-secondary bg-surface hover:bg-surface-sunken cursor-pointer"
                  >
                    {t.batch.retryFailed(counts.failed)}
                  </button>
                )}
                {counts.done > 0 && (
                  <button
                    type="button"
                    onClick={downloadZip}
                    disabled={zipping}
                    className="rounded-lg border border-brand px-3 py-2 text-xs font-semibold text-brand hover:bg-brand-subtle cursor-pointer disabled:opacity-50"
                  >
                    {t.batch.zip(counts.done)}
                  </button>
                )}
                {counts.queued > 0 && (
                  <button
                    type="button"
                    onClick={q.start}
                    className="rounded-lg px-3 py-2 text-xs font-semibold bg-brand text-white hover:bg-brand-hover active:bg-brand-active cursor-pointer"
                  >
                    {finished > 0 ? t.batch.resume(counts.queued) : t.batch.start(counts.queued)}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
