/**
 * 여러 장 일괄 처리 → ZIP (C8)
 *
 * 같은 설정·시드로 한 장씩 차례로 만든다 (메모리 피크는 한 장 분량 + 완성된 결과들).
 * 결과는 이미 압축된 GIF/PNG/MP4라 ZIP은 무압축(store)으로 묶는다.
 * PNG 프레임(ZIP) 결과는 ZIP 안에 ZIP을 넣지 않고 `lineboil_{이름}/` 폴더로 풀어 넣는다.
 * 실패한 파일은 건너뛰고 개수만 알려준다.
 */

import type { GIFResult, ImageFile, ProcessingParams } from '../types'
import { fileToImageFile, type ImageFileMessages } from '../utils/image-file'
import { exportAnimation, revokeResult, timestamp } from './encoder'
import { AbortError, isAbortError, type JobOptions } from './frame-client'

import { BATCH_MAX_FILES } from './batch-limits'

export interface BatchResult {
  blob: Blob
  filename: string
  done: number
  failed: number
}

/** 같은 이름이 있으면 -2, -3 … (폴더는 확장자 없이 끝에 붙인다) */
export function uniqueName(name: string, used: Set<string>, folder = false): string {
  if (!used.has(name)) {
    used.add(name)
    return name
  }
  const dot = folder ? -1 : name.lastIndexOf('.')
  const base = dot > 0 ? name.slice(0, dot) : name
  const ext = dot > 0 ? name.slice(dot) : ''
  for (let i = 2; ; i++) {
    const n = `${base}-${i}${ext}`
    if (!used.has(n)) {
      used.add(n)
      return n
    }
  }
}

function bytesOf(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(new Uint8Array(r.result as ArrayBuffer))
    r.onerror = () => reject(r.error)
    r.readAsArrayBuffer(blob)
  })
}

/** ZIP 항목 이름 → 바이트 */
export type ZipEntries = Record<string, Uint8Array>

/**
 * 결과 하나를 ZIP 항목에 넣는다 (일괄 처리·변형 받기 공용)
 * - 보통: `{base}.{확장자}`
 * - PNG 프레임(ZIP): ZIP 안에 ZIP을 넣지 않고 `{base}/` 폴더로 풀어 넣는다
 */
export async function addResult(entries: ZipEntries, used: Set<string>, base: string, res: GIFResult): Promise<void> {
  const bytes = await bytesOf(res.blob)
  if (res.format === 'PNG_SEQ') {
    const dir = uniqueName(base, used, true)
    const { unzipSync } = await import('fflate')
    for (const [name, data] of Object.entries(unzipSync(bytes))) entries[`${dir}/${name}`] = data
  } else {
    const ext = res.filename.slice(res.filename.lastIndexOf('.'))
    entries[uniqueName(`${base}${ext}`, used)] = bytes
  }
}

/** 결과들은 이미 압축돼 있으므로 무압축(store)으로 묶는다 */
export async function zipResults(entries: ZipEntries): Promise<Blob> {
  const { zipSync } = await import('fflate')
  const zip = zipSync(entries, { level: 0 })
  return new Blob([zip.slice().buffer as ArrayBuffer], { type: 'application/zip' })
}

export async function exportBatch(
  files: File[],
  params: ProcessingParams,
  seed: number,
  messages: ImageFileMessages,
  opts: JobOptions & { onFile?: (index: number, total: number) => void } = {},
): Promise<BatchResult> {
  const list = files.slice(0, BATCH_MAX_FILES)
  const entries: ZipEntries = {}
  const used = new Set<string>()
  let failed = 0

  for (let i = 0; i < list.length; i++) {
    if (opts.signal?.aborted) throw new AbortError()
    opts.onFile?.(i + 1, list.length)
    try {
      const img = await fileToImageFile(list[i], messages)
      const res = await exportAnimation(img, params, seed, {
        signal: opts.signal,
        onProgress: (p) => opts.onProgress?.((i + Math.min(1, p)) / list.length),
      })
      revokeResult(res)
      await addResult(entries, used, `lineboil_${img.name}`, res)
    } catch (err) {
      if (isAbortError(err)) throw err
      failed++
    }
  }

  return {
    blob: await zipResults(entries),
    filename: `lineboil_batch_${timestamp()}.zip`,
    done: list.length - failed,
    failed,
  }
}

export interface VariationItem {
  params: ProcessingParams
  seed: number
  /** 파일 이름 구분자 (시드 또는 프리셋 id) */
  tag: string
}

/**
 * 변형 보기에서 고른 칸들을 현재 출력 설정으로 생성 (V5)
 * - 하나면 그 파일만, 여럿이면 ZIP으로 묶는다
 * - 모두 실패하면 첫 오류를 던진다 (예: 스프라이트 시트가 너무 큼)
 */
export async function exportVariations(
  img: ImageFile,
  items: VariationItem[],
  opts: JobOptions = {},
): Promise<BatchResult> {
  const entries: ZipEntries = {}
  const used = new Set<string>()
  let failed = 0
  let firstError: unknown = null
  let single: { blob: Blob; filename: string } | null = null

  for (let i = 0; i < items.length; i++) {
    if (opts.signal?.aborted) throw new AbortError()
    const { params, seed, tag } = items[i]
    try {
      const res = await exportAnimation(img, params, seed, {
        signal: opts.signal,
        onProgress: (p) => opts.onProgress?.((i + Math.min(1, p)) / items.length),
      })
      revokeResult(res)
      const base = `lineboil_${img.name}_${tag}`
      if (items.length === 1) single = { blob: res.blob, filename: base + res.filename.slice(res.filename.lastIndexOf('.')) }
      else await addResult(entries, used, base, res)
    } catch (err) {
      if (isAbortError(err)) throw err
      failed++
      firstError ??= err
    }
  }

  const done = items.length - failed
  if (done === 0) throw firstError ?? new Error('no result')
  if (single) return { ...single, done, failed }
  return {
    blob: await zipResults(entries),
    filename: `lineboil_${img.name}_variations_${timestamp()}.zip`,
    done,
    failed,
  }
}
