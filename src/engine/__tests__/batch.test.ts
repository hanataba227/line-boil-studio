import { describe, it, expect, vi } from 'vitest'
import { unzipSync } from 'fflate'
import { DEFAULT_PARAMS } from '../../constants/presets'

vi.mock('../../utils/image-file', () => ({
  fileToImageFile: async (f: File) => {
    if (f.name.endsWith('.txt')) throw new Error('unsupported')
    return { name: f.name.replace(/\.[^.]+$/, ''), width: 2, height: 2, dpi: null, dataUrl: '', format: 'PNG' }
  },
}))

vi.mock('../encoder', () => ({
  timestamp: () => 'T',
  exportAnimation: async (img: { name: string }, _p: unknown, _s: number, opts: { onProgress?: (p: number) => void }) => {
    opts.onProgress?.(0.5)
    return { blob: new Blob([`gif:${img.name}`]), objectUrl: 'blob:x', filename: `lineboil_${img.name}_T.gif`, format: 'GIF', width: 2, height: 2 }
  },
}))

const { exportBatch, uniqueName } = await import('../batch')

function readZip(blob: Blob): Promise<Record<string, Uint8Array>> {
  return new Promise((resolve) => {
    const r = new FileReader()
    r.onload = () => resolve(unzipSync(new Uint8Array(r.result as ArrayBuffer)))
    r.readAsArrayBuffer(blob)
  })
}

const msgs = { unsupported: 'u', tooLarge: 't', readFailed: 'r', loadFailed: 'l' }

describe('일괄 처리 (C8)', () => {
  it('같은 이름은 -2, -3으로', () => {
    const used = new Set<string>()
    expect(uniqueName('a.gif', used)).toBe('a.gif')
    expect(uniqueName('a.gif', used)).toBe('a-2.gif')
    expect(uniqueName('a.gif', used)).toBe('a-3.gif')
  })

  it('여러 장을 ZIP으로 묶고, 실패한 파일은 건너뛴다', async () => {
    URL.revokeObjectURL = vi.fn()
    const files = [new File(['1'], 'cat.png'), new File(['2'], 'cat.jpg'), new File(['x'], 'note.txt'), new File(['3'], 'dog.png')]
    const progress: number[] = []
    const res = await exportBatch(files, DEFAULT_PARAMS, 1, msgs, { onProgress: (p) => progress.push(p) })
    expect(res).toMatchObject({ done: 3, failed: 1, filename: 'lineboil_batch_T.zip' })
    const zip = await readZip(res.blob)
    expect(Object.keys(zip).sort()).toEqual(['lineboil_cat-2.gif', 'lineboil_cat.gif', 'lineboil_dog.gif'])
    expect(new TextDecoder().decode(zip['lineboil_dog.gif'])).toBe('gif:dog')
    expect(Math.max(...progress)).toBeLessThanOrEqual(1)
  })

  it('취소하면 AbortError', async () => {
    const ctrl = new AbortController()
    ctrl.abort()
    await expect(exportBatch([new File(['1'], 'a.png')], DEFAULT_PARAMS, 1, msgs, { signal: ctrl.signal })).rejects.toMatchObject({ name: 'AbortError' })
  })
})
