import { describe, it, expect, vi } from 'vitest'
import { unzipSync, zipSync } from 'fflate'
import { DEFAULT_PARAMS } from '../../constants/presets'

vi.mock('../../utils/image-file', () => ({
  fileToImageFile: async (f: File) => {
    if (f.name.endsWith('.txt')) throw new Error('unsupported')
    return { name: f.name.replace(/\.[^.]+$/, ''), width: 2, height: 2, dpi: null, dataUrl: '', format: 'PNG' }
  },
}))

vi.mock('../encoder', () => ({
  timestamp: () => 'T',
  revokeResult: () => {},
  exportAnimation: async (
    img: { name: string },
    p: { outputFormat: string },
    seed: number,
    opts: { onProgress?: (p: number) => void },
  ) => {
    if (seed === 666) throw new Error('SPRITE_TOO_BIG')
    opts.onProgress?.(0.5)
    if (p.outputFormat === 'PNG_SEQ') {
      const zip = zipSync({ [`${img.name}_001.png`]: new Uint8Array([1]), 'frames.json': new Uint8Array([2]) })
      return { blob: new Blob([zip]), objectUrl: 'blob:x', filename: `lineboil_${img.name}_8fps_T.zip`, format: 'PNG_SEQ', width: 2, height: 2 }
    }
    return { blob: new Blob([`gif:${img.name}`]), objectUrl: 'blob:x', filename: `lineboil_${img.name}_T.gif`, format: 'GIF', width: 2, height: 2 }
  },
}))

const { exportBatch, exportVariations, uniqueName } = await import('../batch')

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

  it('PNG 프레임은 ZIP 안에 ZIP 대신 이미지별 폴더로 풀어 넣는다', async () => {
    const files = [new File(['1'], 'cat.png'), new File(['2'], 'cat.jpg'), new File(['3'], 'my.dog.png')]
    const res = await exportBatch(files, { ...DEFAULT_PARAMS, outputFormat: 'PNG_SEQ' }, 1, msgs)
    expect(res).toMatchObject({ done: 3, failed: 0 })
    const zip = await readZip(res.blob)
    expect(Object.keys(zip).sort()).toEqual([
      'lineboil_cat-2/cat_001.png',
      'lineboil_cat-2/frames.json',
      'lineboil_cat/cat_001.png',
      'lineboil_cat/frames.json',
      'lineboil_my.dog/frames.json',
      'lineboil_my.dog/my.dog_001.png',
    ])
  })

  it('변형 받기: 여럿이면 칸 구분자를 붙인 파일을 ZIP으로', async () => {
    const img = { name: 'cat', width: 2, height: 2, dpi: null, dataUrl: '', format: 'PNG' as const }
    const items = [
      { params: DEFAULT_PARAMS, seed: 1, tag: 's1' },
      { params: DEFAULT_PARAMS, seed: 2, tag: 'bold' },
      { params: { ...DEFAULT_PARAMS, outputFormat: 'PNG_SEQ' as const }, seed: 3, tag: 'flow' },
    ]
    const progress: number[] = []
    const res = await exportVariations(img, items, { onProgress: (p) => progress.push(p) })
    expect(res).toMatchObject({ done: 3, failed: 0, filename: 'lineboil_cat_variations_T.zip' })
    expect(Object.keys(await readZip(res.blob)).sort()).toEqual([
      'lineboil_cat_bold.gif',
      'lineboil_cat_flow/cat_001.png',
      'lineboil_cat_flow/frames.json',
      'lineboil_cat_s1.gif',
    ])
    expect(Math.max(...progress)).toBeLessThanOrEqual(1)
  })

  it('변형 받기: 하나면 ZIP 없이 그 파일만', async () => {
    const img = { name: 'cat', width: 2, height: 2, dpi: null, dataUrl: '', format: 'PNG' as const }
    const res = await exportVariations(img, [{ params: DEFAULT_PARAMS, seed: 1, tag: 'sz' }])
    expect(res).toMatchObject({ done: 1, failed: 0, filename: 'lineboil_cat_sz.gif' })
  })

  it('변형 받기: 일부 실패는 건너뛰고, 모두 실패하면 첫 오류를 던진다', async () => {
    const img = { name: 'cat', width: 2, height: 2, dpi: null, dataUrl: '', format: 'PNG' as const }
    const ok = { params: DEFAULT_PARAMS, seed: 1, tag: 'a' }
    const bad = { params: DEFAULT_PARAMS, seed: 666, tag: 'b' }
    expect(await exportVariations(img, [ok, bad])).toMatchObject({ done: 1, failed: 1 })
    await expect(exportVariations(img, [bad])).rejects.toThrow('SPRITE_TOO_BIG')
  })

  it('취소하면 AbortError', async () => {
    const ctrl = new AbortController()
    ctrl.abort()
    await expect(exportBatch([new File(['1'], 'a.png')], DEFAULT_PARAMS, 1, msgs, { signal: ctrl.signal })).rejects.toMatchObject({ name: 'AbortError' })
  })
})
