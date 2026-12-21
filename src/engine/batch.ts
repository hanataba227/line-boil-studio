/**
 * 여러 장 일괄 처리 → ZIP (C8)
 *
 * 같은 설정·시드로 한 장씩 차례로 만든다 (메모리 피크는 한 장 분량 + 완성된 결과들).
 * 결과는 이미 압축된 GIF/PNG/MP4라 ZIP은 무압축(store)으로 묶는다.
 * PNG 프레임(ZIP) 결과는 ZIP 안에 ZIP을 넣지 않고 `lineboil_{이름}/` 폴더로 풀어 넣는다.
 * 실패한 파일은 건너뛰고 개수만 알려준다.
 */

import type { ProcessingParams } from '../types'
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

export async function exportBatch(
  files: File[],
  params: ProcessingParams,
  seed: number,
  messages: ImageFileMessages,
  opts: JobOptions & { onFile?: (index: number, total: number) => void } = {},
): Promise<BatchResult> {
  const list = files.slice(0, BATCH_MAX_FILES)
  const entries: Record<string, Uint8Array> = {}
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
      const bytes = await bytesOf(res.blob)
      if (res.format === 'PNG_SEQ') {
        const dir = uniqueName(`lineboil_${img.name}`, used, true)
        const { unzipSync } = await import('fflate')
        for (const [name, data] of Object.entries(unzipSync(bytes))) entries[`${dir}/${name}`] = data
      } else {
        const ext = res.filename.slice(res.filename.lastIndexOf('.'))
        entries[uniqueName(`lineboil_${img.name}${ext}`, used)] = bytes
      }
    } catch (err) {
      if (isAbortError(err)) throw err
      failed++
    }
  }

  const { zipSync } = await import('fflate')
  const zip = zipSync(entries, { level: 0 })
  return {
    blob: new Blob([zip.slice().buffer as ArrayBuffer], { type: 'application/zip' }),
    filename: `lineboil_batch_${timestamp()}.zip`,
    done: list.length - failed,
    failed,
  }
}
