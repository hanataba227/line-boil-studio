/**
 * 여러 장 일괄 처리 · 변형 받기 · ZIP 묶기
 *
 * - 일괄 처리는 대기열(useBatchQueue)이 파일마다 exportOne()을 부르고, 끝난 결과를 zipBatch()로 묶는다.
 *   모든 파일은 같은 설정·시드로 만든다.
 * - 실패는 BatchItemError로 이유를 나눠 알려 준다 (이미지 / 스프라이트 크기 / MP4 / 메모리 / 기타).
 * - 결과는 이미 압축된 GIF/PNG/MP4라 ZIP은 무압축(store)으로 묶는다.
 *   PNG 프레임(ZIP) 결과는 ZIP 안에 ZIP을 넣지 않고 `lineboil_{이름}_{속도}fps/` 폴더로 풀어 넣는다.
 */

import type { ExportResult, Fitted, ImageFile, ProcessingParams } from '../types'
import { fileToImageFile, type ImageFileMessages } from '../utils/image-file'
import { SPRITE_TOO_BIG, exportAnimation, sheetDims, timestamp, type ExportOptions } from './encoder'
import { AbortError, isAbortError, type JobOptions } from './frame-client'
import { MP4_UNSUPPORTED } from './mp4-dims'

export interface BatchResult {
  blob: Blob
  filename: string
  done: number
  failed: number
  /** 만든 파일 하나하나의 크기 (바이트) */
  sizes: number[]
  /** 하나만 만들었을 때 줄인 것 */
  fitted?: Fitted
  /** 한도에 맞춰 줄인 개수 */
  fittedCount: number
  solid?: boolean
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
export type ResultFile = Pick<ExportResult, 'blob' | 'filename' | 'format' | 'fitted' | 'solid'>

export async function addResult(entries: ZipEntries, used: Set<string>, base: string, res: ResultFile): Promise<void> {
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

/** PNG 프레임은 편집 프로그램에서 맞춰야 할 속도를 이름에 적는다 */
const fpsTag = (p: ProcessingParams) => (p.outputFormat === 'PNG_SEQ' ? `_${p.fps}fps` : '')

export type BatchErrorKind = 'image' | 'sprite' | 'mp4' | 'memory' | 'unknown'

/** 파일 하나가 실패한 이유 (UI가 문구로 바꾼다) */
export class BatchItemError extends Error {
  constructor(
    readonly kind: BatchErrorKind,
    message: string,
    /** sprite: 만들려던 시트 크기 */
    readonly size?: { width: number; height: number },
  ) {
    super(message)
    this.name = 'BatchItemError'
  }
}

function isMemoryError(err: unknown): boolean {
  if (err instanceof RangeError) return true
  const msg = err instanceof Error ? err.message : String(err)
  return /out of memory|allocation|memory/i.test(msg)
}

export interface BatchOutput extends ResultFile {
  /** 확장자를 뺀 원본 이름 */
  name: string
  /** ZIP 안에서 쓸 이름 (확장자 없음) */
  base: string
}

/**
 * 파일 하나를 현재 설정으로 만든다 (일괄 처리 대기열이 파일마다 부른다)
 * 취소는 AbortError, 실패는 BatchItemError로 던진다.
 */
export async function exportOne(
  file: File,
  params: ProcessingParams,
  seed: number,
  messages: ImageFileMessages,
  opts: JobOptions = {},
): Promise<BatchOutput> {
  if (opts.signal?.aborted) throw new AbortError()
  let img: ImageFile
  try {
    img = await fileToImageFile(file, messages)
  } catch (err) {
    // 형식·크기·읽기 오류는 이미 사용자용 문구
    throw new BatchItemError('image', err instanceof Error ? err.message : messages.loadFailed)
  }
  if (opts.signal?.aborted) throw new AbortError()
  try {
    const res = await exportAnimation(img, params, seed, opts)
    return { name: img.name, base: `lineboil_${img.name}${fpsTag(params)}`, blob: res.blob, filename: res.filename, format: res.format, fitted: res.fitted, solid: res.solid }
  } catch (err) {
    if (isAbortError(err)) throw err
    const msg = err instanceof Error ? err.message : String(err)
    if (msg === SPRITE_TOO_BIG) {
      const s = sheetDims(img, params)
      throw new BatchItemError('sprite', msg, { width: s.width, height: s.height })
    }
    if (msg === MP4_UNSUPPORTED) throw new BatchItemError('mp4', msg)
    if (isMemoryError(err)) throw new BatchItemError('memory', msg)
    throw new BatchItemError('unknown', msg)
  }
}

/** 끝난 결과들을 ZIP 하나로 (이름이 겹치면 -2, -3 …) */
export async function zipBatch(outputs: BatchOutput[]): Promise<{ blob: Blob; filename: string }> {
  const entries: ZipEntries = {}
  const used = new Set<string>()
  for (const o of outputs) await addResult(entries, used, o.base, o)
  return { blob: await zipResults(entries), filename: `lineboil_batch_${timestamp()}.zip` }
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
  opts: ExportOptions = {},
): Promise<BatchResult> {
  const entries: ZipEntries = {}
  const used = new Set<string>()
  const sizes: number[] = []
  let failed = 0
  let firstError: unknown = null
  let fittedCount = 0
  /** 같은 그림이라 모든 칸이 같다 */
  let solid: boolean | undefined
  let single: { blob: Blob; filename: string; fitted?: Fitted } | null = null

  for (let i = 0; i < items.length; i++) {
    if (opts.signal?.aborted) throw new AbortError()
    const { params, seed, tag } = items[i]
    try {
      const res = await exportAnimation(img, params, seed, {
        signal: opts.signal,
        hold: opts.hold,
        onProgress: (p) => opts.onProgress?.((i + Math.min(1, p)) / items.length),
      })
      sizes.push(res.blob.size)
      if (res.fitted) fittedCount++
      solid = res.solid
      const base = `lineboil_${img.name}_${tag}${fpsTag(params)}`
      if (items.length === 1) single = { blob: res.blob, filename: base + res.filename.slice(res.filename.lastIndexOf('.')), fitted: res.fitted }
      else await addResult(entries, used, base, res)
    } catch (err) {
      if (isAbortError(err)) throw err
      failed++
      firstError ??= err
    }
  }

  const done = items.length - failed
  if (done === 0) throw firstError ?? new Error('no result')
  if (single) return { ...single, done, failed, sizes, fittedCount, solid }
  return {
    blob: await zipResults(entries),
    filename: `lineboil_${img.name}_variations_${timestamp()}.zip`,
    done,
    failed,
    sizes,
    fittedCount,
    solid,
  }
}
