import { describe, it, expect } from 'vitest'
import { blitFrame, spriteGrid, spriteSize, SPRITE_MAX_SIDE } from '../sprite'

describe('스프라이트 배치', () => {
  it('격자는 정사각형에 가깝다', () => {
    expect(spriteGrid(1, 'grid')).toEqual({ cols: 1, rows: 1 })
    expect(spriteGrid(4, 'grid')).toEqual({ cols: 2, rows: 2 })
    expect(spriteGrid(5, 'grid')).toEqual({ cols: 3, rows: 2 })
    expect(spriteGrid(9, 'grid')).toEqual({ cols: 3, rows: 3 })
    expect(spriteGrid(10, 'grid')).toEqual({ cols: 4, rows: 3 })
  })

  it('가로 한 줄은 1행', () => {
    expect(spriteGrid(6, 'row')).toEqual({ cols: 6, rows: 1 })
  })

  it('시트 크기와 한계', () => {
    expect(spriteSize(100, 50, 5, 'grid')).toMatchObject({ width: 300, height: 100, tooBig: false })
    expect(spriteSize(SPRITE_MAX_SIDE / 2, 10, 2, 'row').tooBig).toBe(false)
    expect(spriteSize(SPRITE_MAX_SIDE / 2 + 1, 10, 2, 'row').tooBig).toBe(true)
    // 긴 변은 괜찮지만 면적이 넘는 경우
    expect(spriteSize(4000, 4000, 4, 'grid').tooBig).toBe(true)
  })

  it('blitFrame은 i번째 칸에 복사한다', () => {
    const sheet = new Uint8ClampedArray(4 * 2 * 4) // 4×2 시트, 2×2 프레임 2열
    const frame = new Uint8ClampedArray(2 * 2 * 4).fill(7)
    blitFrame(sheet, 4, frame, 2, 2, 1, 2)
    const filled = Array.from({ length: 8 }, (_, p) => sheet[p * 4])
    expect(filled).toEqual([0, 0, 7, 7, 0, 0, 7, 7])
  })
})

describe('결과 파일 이름', async () => {
  const { resultFilename } = await import('../encoder')
  const { DEFAULT_PARAMS } = await import('../../constants/presets')
  it('포맷마다 규칙대로', () => {
    const p = { ...DEFAULT_PARAMS, frameCount: 12, fps: 10 }
    expect(resultFilename('cat', { ...p, outputFormat: 'SPRITE' }, 'T')).toBe('lineboil_cat_12f_4x3_T.png')
    expect(resultFilename('cat', { ...p, outputFormat: 'SPRITE', spriteLayout: 'row' }, 'T')).toBe('lineboil_cat_12f_12x1_T.png')
    expect(resultFilename('cat', { ...p, outputFormat: 'PNG_SEQ' }, 'T')).toBe('lineboil_cat_10fps_T.zip')
    expect(resultFilename('cat', { ...p, outputFormat: 'APNG' }, 'T')).toBe('lineboil_cat_T.png')
    expect(resultFilename('cat', { ...p, outputFormat: 'MP4' }, 'T')).toBe('lineboil_cat_T.mp4')
  })
})
