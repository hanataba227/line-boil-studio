/**
 * 일괄 처리 대기열 (B1–B8, B10)
 *
 * - 파일을 넣으면 바로 처리하지 않고 대기열에 둔다. 최대 BATCH_MAX_FILES장, 넘치면 몇 장 빠졌는지 알려 준다.
 * - start()는 대기 중인 파일을 차례로 하나씩 처리한다. 모든 파일은 시작할 때의 설정·시드로 만든다.
 * - cancel()은 처리 중인 파일만 대기로 되돌리고, 끝난 결과는 남긴다.
 * - 실패한 파일은 이유와 함께 남고, retry(id)·retryFailed()로 다시 처리한다.
 *
 * 항목 목록은 ref를 원본으로 두고 상태에 복사한다. 처리 루프가 await 사이에도 최신 목록을 바로 읽어야 하기 때문.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import type { ProcessingParams } from '../types'
import type { ImageFileMessages } from '../utils/image-file'
import { BATCH_MAX_FILES } from '../engine/batch-limits'
import { BatchItemError, exportOne, type BatchErrorKind, type BatchOutput } from '../engine/batch'
import { isAbortError } from '../engine/frame-client'

export type ItemStatus = 'queued' | 'running' | 'done' | 'failed'

export interface QueueItem {
  id: string
  file: File
  /** 64px 썸네일 objectURL (만들 수 없으면 없음) */
  thumbUrl?: string
  /** 원본 크기 (썸네일을 만들며 알아낸 값) */
  width?: number
  height?: number
  status: ItemStatus
  progress: number
  result?: BatchOutput
  error?: { kind: BatchErrorKind; message: string; size?: { width: number; height: number } }
}

const THUMB_PX = 64

let idSeq = 0
const newId = () => `b${++idSeq}`

/** 64px 썸네일과 원본 크기 (createImageBitmap이 없거나 깨진 파일이면 null) */
async function makeThumb(file: File): Promise<{ url: string; width: number; height: number } | null> {
  if (typeof createImageBitmap !== 'function') return null
  let bmp: ImageBitmap | null = null
  try {
    bmp = await createImageBitmap(file)
    const scale = THUMB_PX / Math.max(bmp.width, bmp.height)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bmp.width * scale))
    canvas.height = Math.max(1, Math.round(bmp.height * scale))
    canvas.getContext('2d')?.drawImage(bmp, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
    return blob ? { url: URL.createObjectURL(blob), width: bmp.width, height: bmp.height } : null
  } catch {
    return null
  } finally {
    bmp?.close()
  }
}

export interface BatchQueue {
  items: QueueItem[]
  running: boolean
  /** 마지막으로 넣을 때 한도를 넘어 빠진 장 수 */
  dropped: number
  add: (files: File[]) => void
  remove: (id: string) => void
  clear: () => void
  start: () => void
  cancel: () => void
  retry: (id: string) => void
  retryFailed: () => void
}

export function useBatchQueue(params: ProcessingParams, seed: number, messages: ImageFileMessages): BatchQueue {
  const [items, setItems] = useState<QueueItem[]>([])
  const [running, setRunning] = useState(false)
  const [dropped, setDropped] = useState(0)
  const ref = useRef<QueueItem[]>([])
  const ctrlRef = useRef<AbortController | null>(null)
  const runningRef = useRef(false)
  const disposed = useRef(false)
  const latest = useRef({ params, seed, messages })
  latest.current = { params, seed, messages }

  const update = useCallback((fn: (list: QueueItem[]) => QueueItem[]) => {
    if (disposed.current) return
    ref.current = fn(ref.current)
    setItems(ref.current)
  }, [])
  const patch = useCallback(
    (id: string, p: Partial<QueueItem>) => update((list) => list.map((it) => (it.id === id ? { ...it, ...p } : it))),
    [update],
  )

  const revoke = (list: QueueItem[]) => list.forEach((it) => it.thumbUrl && URL.revokeObjectURL(it.thumbUrl))

  // 닫으면(언마운트) 처리 중단, 썸네일 해제
  useEffect(() => {
    disposed.current = false
    return () => {
      disposed.current = true
      ctrlRef.current?.abort()
      revoke(ref.current)
    }
  }, [])

  const add = useCallback(
    (files: File[]) => {
      const room = Math.max(0, BATCH_MAX_FILES - ref.current.length)
      const taken = files.slice(0, room)
      setDropped(files.length - taken.length)
      if (taken.length === 0) return
      const added: QueueItem[] = taken.map((file) => ({ id: newId(), file, status: 'queued', progress: 0 }))
      update((list) => [...list, ...added])
      // 썸네일은 한 장씩 (큰 이미지 여러 장을 한꺼번에 디코딩하지 않도록)
      void (async () => {
        for (const it of added) {
          const th = await makeThumb(it.file)
          if (!th) continue
          if (disposed.current || !ref.current.some((x) => x.id === it.id)) {
            URL.revokeObjectURL(th.url)
            continue
          }
          patch(it.id, { thumbUrl: th.url, width: th.width, height: th.height })
        }
      })()
    },
    [update, patch],
  )

  const remove = useCallback(
    (id: string) => {
      const it = ref.current.find((x) => x.id === id)
      if (!it || it.status === 'running') return
      revoke([it])
      update((list) => list.filter((x) => x.id !== id))
    },
    [update],
  )

  const clear = useCallback(() => {
    if (runningRef.current) return
    revoke(ref.current)
    update(() => [])
    setDropped(0)
  }, [update])

  const start = useCallback(() => {
    if (runningRef.current) return
    runningRef.current = true
    setRunning(true)
    const ctrl = new AbortController()
    ctrlRef.current = ctrl
    // 시작할 때의 설정·시드로 끝까지 (B10)
    const { params: p, seed: s, messages: m } = latest.current
    void (async () => {
      try {
        for (;;) {
          if (ctrl.signal.aborted || disposed.current) break
          const next = ref.current.find((it) => it.status === 'queued')
          if (!next) break
          patch(next.id, { status: 'running', progress: 0, error: undefined })
          let last = -1
          try {
            const result = await exportOne(next.file, p, s, m, {
              signal: ctrl.signal,
              onProgress: (v) => {
                const pct = Math.round(Math.min(1, v) * 100)
                if (pct !== last) {
                  last = pct
                  patch(next.id, { progress: pct / 100 })
                }
              },
            })
            patch(next.id, { status: 'done', progress: 1, result })
          } catch (err) {
            if (isAbortError(err)) {
              patch(next.id, { status: 'queued', progress: 0 })
              break
            }
            const e =
              err instanceof BatchItemError
                ? { kind: err.kind, message: err.message, size: err.size }
                : { kind: 'unknown' as const, message: err instanceof Error ? err.message : String(err) }
            patch(next.id, { status: 'failed', progress: 0, error: e })
          }
        }
      } finally {
        runningRef.current = false
        if (ctrlRef.current === ctrl) ctrlRef.current = null
        if (!disposed.current) setRunning(false)
      }
    })()
  }, [patch])

  const cancel = useCallback(() => ctrlRef.current?.abort(), [])

  const retry = useCallback(
    (id: string) => {
      const it = ref.current.find((x) => x.id === id)
      if (!it || it.status !== 'failed') return
      patch(id, { status: 'queued', error: undefined })
      start()
    },
    [patch, start],
  )

  const retryFailed = useCallback(() => {
    if (!ref.current.some((it) => it.status === 'failed')) return
    update((list) => list.map((it) => (it.status === 'failed' ? { ...it, status: 'queued', error: undefined } : it)))
    start()
  }, [update, start])

  return { items, running, dropped, add, remove, clear, start, cancel, retry, retryFailed }
}
