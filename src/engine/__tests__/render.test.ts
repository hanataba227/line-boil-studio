import { describe, it, expect } from 'vitest'
import UPNG from 'upng-js'
import { forEachFrame, generateFrames, renderFrame, type RenderSpec } from '../render'
import { generateNoiseField } from '../displacement'
import { mulberry32 } from '../rng'
import { encodeAnimation as encode, renderPreviewFrames } from '../frame-client'
import { buildSpec } from '../spec'
import { DEFAULT_PARAMS } from '../../constants/presets'
import { unzipSync } from 'fflate'
import type { EncodeOptions } from '../job'

const encodeAnimation = async (...a: Parameters<typeof encode>) => (await encode(...a)).blob

/** 인코딩 공통 옵션 */
const opt = (o: Partial<EncodeOptions> & Pick<EncodeOptions, 'format'>): EncodeOptions => ({
  fps: 8,
  transparent: false,
  compact: false,
  name: 'img',
  spriteLayout: 'grid',
  ...o,
})

function stripes(w: number, h: number, alpha = 255): ImageData {
  const img = new ImageData(w, h)
  for (let i = 0; i < w * h; i++) {
    const v = (i % w) % 4 < 2 ? 0 : 255
    img.data.set([v, v, v, alpha], i * 4)
  }
  return img
}

const spec: RenderSpec = {
  frameCount: 3,
  style: 'jitter',
  strength: 2,
  noiseW: 4,
  noiseH: 3,
  blurRatio: 0.05,
  lineOnly: false,
  lineVer: 1,
  side: 540,
  edge: 0,
  lineThreshold: 0.4,
}

/** jsdom Blob에는 arrayBuffer()가 없다 */
function bytesOf(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as ArrayBuffer)
    r.onerror = () => reject(r.error)
    r.readAsArrayBuffer(blob)
  })
}

const same = (a: ImageData, b: ImageData) => a.data.every((v, i) => v === b.data[i])

describe('renderFrame', () => {
  it('strength 0이면 원본과 같다', () => {
    const src = stripes(16, 12)
    const out = new ImageData(16, 12)
    renderFrame(src, generateNoiseField(4, 3, 0, mulberry32(1)), { ...spec, strength: 0 }, out)
    expect(same(src, out)).toBe(true)
  })

  it('노이즈가 0.5(변위 0)이면 원본과 같다', () => {
    const src = stripes(8, 8)
    const out = new ImageData(8, 8)
    const field = { w: 2, h: 2, dx: new Float32Array(4).fill(0.5), dy: new Float32Array(4).fill(0.5) }
    renderFrame(src, field, spec, out)
    expect(same(src, out)).toBe(true)
  })

  it('lineOnly: 흰 배경만 있는 영역은 움직이지 않는다', () => {
    // 왼쪽 절반만 검은 줄무늬, 오른쪽 절반은 균일하지 않은 밝은 회색 그라데이션
    const w = 32
    const h = 8
    const src = new ImageData(w, h)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const v = x < 16 ? ((x % 4) < 2 ? 0 : 255) : 200 + (x % 8) * 5
        src.data.set([v, v, v, 255], (y * w + x) * 4)
      }
    const out = new ImageData(w, h)
    renderFrame(src, generateNoiseField(4, 2, 0, mulberry32(9)), { ...spec, strength: 3, lineOnly: true }, out)
    for (let y = 0; y < h; y++)
      for (let x = 24; x < w; x++) {
        const i = (y * w + x) * 4
        expect(out.data[i]).toBe(src.data[i])
      }
  })
})

describe('프레임 생성', () => {
  it('같은 시드 → 같은 프레임, 다른 시드 → 다른 프레임', () => {
    const src = stripes(24, 16)
    const a = generateFrames(src, spec, 7)
    const b = generateFrames(src, spec, 7)
    const c = generateFrames(src, spec, 8)
    expect(same(a[1], b[1])).toBe(true)
    expect(same(a[1], c[1])).toBe(false)
  })

  it('smooth 스타일도 frameCount만큼 만들고 프레임끼리 다르다', () => {
    const f = generateFrames(stripes(24, 16), { ...spec, style: 'smooth', frameCount: 6 }, 3)
    expect(f).toHaveLength(6)
    expect(same(f[0], f[1])).toBe(false)
  })

  it('forEachFrame은 출력 버퍼 하나를 재사용한다 (스트리밍)', () => {
    const seen = new Set<ImageData>()
    forEachFrame(stripes(8, 8), spec, 1, (f) => seen.add(f))
    expect(seen.size).toBe(1)
  })

  it('완전 투명 영역은 투명으로 유지, 원본은 변경하지 않는다', () => {
    const src = stripes(16, 16, 0)
    const before = Array.from(src.data)
    const [f] = generateFrames(src, spec, 1)
    expect(f.data.every((v, i) => i % 4 !== 3 || v === 0)).toBe(true)
    expect(Array.from(src.data)).toEqual(before)
  })
})

describe('buildSpec', () => {
  it('노이즈 격자는 렌더 배율과 무관하다 (미리보기 = 출력 모양)', () => {
    for (const calc of [1, 2] as const) {
    const p = { ...DEFAULT_PARAMS, calc, scale: 32, padding: 16 }
    const full = buildSpec(p, 1000, 700, 1)
    const preview = buildSpec(p, 1000, 700, 0.48)
    expect(preview.noiseW).toBe(full.noiseW)
    expect(preview.noiseH).toBe(full.noiseH)
    expect(full.noiseW).toBe(calc === 1 ? Math.ceil(1032 / 32) : Math.ceil(1032 / (32 * (700 / 540))))
    expect(preview.strength).toBeCloseTo(full.strength * 0.48)
    }
  })
})

describe('인코딩 (Worker 없는 환경 → 인라인)', () => {
  it('미리보기 프레임을 돌려주고 원본 버퍼는 유지된다', async () => {
    const src = stripes(16, 16)
    const frames = await renderPreviewFrames(src, spec, 5)
    expect(frames).toHaveLength(3)
    expect(src.data.length).toBe(16 * 16 * 4)
  })

  it('GIF: 헤더와 프레임 수가 맞다', async () => {
    const blob = await encodeAnimation(stripes(16, 16), spec, 5, opt({ format: 'GIF' }))
    const b = new Uint8Array(await bytesOf(blob))
    expect(String.fromCharCode(...b.slice(0, 6))).toBe('GIF89a')
    let gce = 0
    for (let i = 0; i < b.length - 1; i++) if (b[i] === 0x21 && b[i + 1] === 0xf9) gce++
    expect(gce).toBe(3)
    expect(blob.type).toBe('image/gif')
  })

  it('APNG(풀컬러): 디코딩하면 생성 프레임과 픽셀 단위로 같다 (반투명 포함)', async () => {
    const src = stripes(16, 16)
    for (let i = 0; i < 256; i++) src.data[i * 4 + 3] = i % 16 < 8 ? 160 : 0
    const expected = generateFrames(src, spec, 9)
    const blob = await encodeAnimation(src, spec, 9, opt({ format: 'APNG', transparent: true }))
    const decoded = UPNG.toRGBA8(UPNG.decode(await bytesOf(blob))).map((x) => new Uint8Array(x))
    expect(decoded).toHaveLength(3)
    decoded.forEach((frame, i) => {
      const exp = expected[i].data
      for (let p = 0; p < exp.length; p += 4) {
        if (exp[p + 3] === 0) expect(frame[p + 3]).toBe(0)
        else expect(Array.from(frame.slice(p, p + 4))).toEqual(Array.from(exp.slice(p, p + 4)))
      }
    })
  })

  it('APNG(256색): 풀컬러보다 작고 3프레임으로 디코딩된다', async () => {
    // 색이 많은 그라데이션 이미지
    const src = new ImageData(64, 64)
    for (let i = 0; i < 64 * 64; i++) src.data.set([i % 256, (i * 7) % 256, (i * 13) % 256, 255], i * 4)
    const full = await encodeAnimation(src, spec, 2, opt({ format: 'APNG' }))
    const compact = await encodeAnimation(src, spec, 2, opt({ format: 'APNG', compact: true }))
    expect(compact.size).toBeLessThan(full.size)
    expect(UPNG.decode(await bytesOf(compact)).frames).toHaveLength(3)
  })

  it('PNG 프레임: ZIP 안 PNG가 생성 프레임과 같고 frames.json이 있다', async () => {
    const src = stripes(16, 12)
    const expected = generateFrames(src, spec, 4)
    const blob = await encodeAnimation(src, spec, 4, opt({ format: 'PNG_SEQ', fps: 12, name: 'cat' }))
    expect(blob.type).toBe('application/zip')
    const files = unzipSync(new Uint8Array(await bytesOf(blob)))
    expect(Object.keys(files).sort()).toEqual(['cat_001.png', 'cat_002.png', 'cat_003.png', 'frames.json'])
    expect(JSON.parse(new TextDecoder().decode(files['frames.json']))).toEqual({
      fps: 12,
      frameCount: 3,
      width: 16,
      height: 12,
      loop: true,
    })
    expected.forEach((exp, i) => {
      const img = UPNG.decode(files[`cat_00${i + 1}.png`].slice().buffer)
      expect([img.width, img.height]).toEqual([16, 12])
      expect(Array.from(new Uint8Array(UPNG.toRGBA8(img)[0]))).toEqual(Array.from(exp.data))
    })
  })

  it('번호만 적는 PNG 프레임: PNG 말고 다른 파일은 없다', async () => {
    const blob = await encodeAnimation(stripes(16, 12), { ...spec, frameCount: 10 }, 4, opt({ format: 'PNG_SEQ', name: 'cat', numbered: true }))
    const names = Object.keys(unzipSync(new Uint8Array(await bytesOf(blob))))
    expect(names).toEqual(['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'].map((n) => `${n}.png`))
  })

  it('스프라이트(격자): 3프레임 → 2×2 시트, 칸마다 생성 프레임, 빈 칸은 흰색', async () => {
    const src = stripes(8, 6)
    const expected = generateFrames(src, spec, 7)
    const blob = await encodeAnimation(src, spec, 7, opt({ format: 'SPRITE' }))
    expect(blob.type).toBe('image/png')
    const img = UPNG.decode(await bytesOf(blob))
    expect([img.width, img.height]).toEqual([16, 12])
    const px = new Uint8Array(UPNG.toRGBA8(img)[0])
    const at = (x: number, y: number) => Array.from(px.slice((y * 16 + x) * 4, (y * 16 + x) * 4 + 4))
    expected.forEach((exp, i) => {
      const x0 = (i % 2) * 8
      const y0 = Math.floor(i / 2) * 6
      for (let y = 0; y < 6; y++)
        for (let x = 0; x < 8; x++) expect(at(x0 + x, y0 + y)).toEqual(Array.from(exp.data.slice((y * 8 + x) * 4, (y * 8 + x) * 4 + 4)))
    })
    expect(at(12, 9)).toEqual([255, 255, 255, 255])
  })

  it('스프라이트(가로 한 줄·투명): 시트가 가로로 이어지고 빈 칸 없음', async () => {
    const blob = await encodeAnimation(stripes(8, 6), spec, 7, opt({ format: 'SPRITE', spriteLayout: 'row', transparent: true }))
    const img = UPNG.decode(await bytesOf(blob))
    expect([img.width, img.height]).toEqual([24, 6])
  })

  it('스프라이트가 한계를 넘으면 SPRITE_TOO_BIG', async () => {
    const big: RenderSpec = { ...spec, frameCount: 2 }
    await expect(encodeAnimation(new ImageData(4100, 1), big, 1, opt({ format: 'SPRITE', spriteLayout: 'row' }))).rejects.toThrow(
      'SPRITE_TOO_BIG',
    )
  })

  it('이미 취소된 signal이면 AbortError로 거부된다', async () => {
    const ctrl = new AbortController()
    ctrl.abort()
    await expect(renderPreviewFrames(stripes(8, 8), spec, 1, { signal: ctrl.signal })).rejects.toThrow('취소')
  })
})
