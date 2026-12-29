/**
 * 비교 화면 — 그림 자리에 나오는 격자
 *
 * - 칸들은 하나의 타이머로 함께 움직인다 (같은 시각 → 칸마다 자기 속도로 프레임 계산)
 * - 칸을 누르면 적용, 길게 누르고 있으면 원본, 왼쪽 위 체크로 받을 칸을 고른다
 * - 고른 칸은 화면에 하나뿐인 금색 버튼으로 받는다 (GetBar)
 */

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { ImageFile, ProcessingParams } from '../types'
import type { VariationFrames } from '../hooks/useVariationFrames'
import {
  VARIATION_COUNTS,
  canMix,
  cellParams,
  isCurrentCell,
  type VariationCell,
  type VariationCount,
  type VariationMode,
  type VariationState,
} from '../state/variations'
import { useT, type Messages } from '../i18n'
import { canvasLayout } from '../engine/canvas'
import { fitPurpose } from '../constants/purposes'
import { cx } from '../utils/cx'
import { Button } from './ui/Button'
import { Choice } from './ui/Choice'
import { Original } from './Original'
import { PlayLabel } from './PlayLabel'

const HOLD_MS = 350

interface Props {
  image: ImageFile
  params: ProcessingParams
  seed: number
  state: VariationState
  frames: VariationFrames
  playing: boolean
  /** 키보드로 원본을 보는 중. 모든 칸에 보여 준다 */
  showOriginal: boolean
  /** 만드는 중에는 새로 섞기를 막는다 */
  busy: boolean
  /** 받을 칸을 체크할 수 있는가 (샘플이면 아니다) */
  selectable: boolean
  onApply: (index: number) => void
  onToggleSelect: (key: string) => void
  onMode: (mode: VariationMode) => void
  onCount: (count: VariationCount) => void
  onReshuffle: () => void
  onNewPattern: () => void
  onTogglePlay: () => void
  onClose: () => void
}

function cellLabel(t: Messages, cell: VariationCell, index: number): string {
  if (!cell.preset) return t.compare.pattern(index + 1)
  return cell.preset.kind === 'builtin' ? t.presets[cell.preset.id].name : cell.preset.preset.name
}

export default function VariationGrid(p: Props) {
  const { image, params, seed, state, frames, playing } = p
  const t = useT()
  const { mode, count, cells } = state
  /** 용도의 규격에 맞춘 설정 (배경이 다를 수 있다) */
  const fit = fitPurpose(params)
  const layout = canvasLayout(image.width, image.height, params)
  const ratio = layout.boxW / layout.boxH
  const few = cells.length <= 4
  /** 아주 길거나 납작한 그림. 체크가 그림을 가리지 않게 이름 아래(긴 그림)나 옆(납작한 그림)에 두고 열 수를 바꾼다 */
  const tall = ratio < 0.5
  const flat = ratio > 2
  const below = p.selectable && tall
  const aside = p.selectable && flat
  const cols = flat || few ? 2 : 3
  const wideCols = tall ? (cells.length <= 8 ? 4 : 5) : few ? 2 : 3

  // ── 함께 움직이기 ───────────────────────────────────────
  const canvases = useRef(new Map<string, HTMLCanvasElement>())
  const latest = useRef({ cells, frames, params, playing })
  latest.current = { cells, frames, params, playing }
  useEffect(() => {
    let clock = 0
    let last = performance.now()
    const drawn = new Map<string, { frames: ImageData[]; idx: number; canvas: HTMLCanvasElement }>()
    let id = 0
    const tick = (now: number) => {
      const cur = latest.current
      // rAF 시각이 시작 시각보다 앞설 수 있다 — 시간은 앞으로만
      if (cur.playing) clock += Math.max(0, now - last)
      last = now
      for (const cell of cur.cells) {
        const f = cur.frames[cell.key]
        const canvas = canvases.current.get(cell.key)
        if (!f?.length || !canvas) continue
        const fps = fitPurpose(cellParams(cell, cur.params)).fps
        const idx = Math.floor((clock * fps) / 1000) % f.length
        const d = drawn.get(cell.key)
        if (d && d.frames === f && d.idx === idx && d.canvas === canvas) continue
        try {
          if (canvas.width !== f[0].width || canvas.height !== f[0].height) {
            canvas.width = f[0].width
            canvas.height = f[0].height
          }
          canvas.getContext('2d')?.putImageData(f[idx], 0, 0)
          drawn.set(cell.key, { frames: f, idx, canvas })
        } catch {
          // 한 칸이 실패해도 나머지는 계속 움직인다
        }
      }
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [])

  // ── 누르면 적용, 길게 누르면 원본 ──────────────────────────
  const [comparing, setComparing] = useState<string | null>(null)
  const hold = useRef<{ timer?: ReturnType<typeof setTimeout>; long: boolean }>({ long: false })
  const startHold = (key: string) => {
    hold.current.long = false
    clearTimeout(hold.current.timer)
    hold.current.timer = setTimeout(() => {
      hold.current.long = true
      setComparing(key)
    }, HOLD_MS)
  }
  const endHold = () => {
    clearTimeout(hold.current.timer)
    setComparing(null)
  }
  useEffect(() => () => clearTimeout(hold.current.timer), [])

  return (
    <div className="grid w-full max-w-[37.5rem] grid-cols-[minmax(0,1fr)] gap-3">
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
        <Choice
          name="compare-mode"
          label={t.compare.mode}
          value={mode}
          options={[
            { value: 'seed', label: t.compare.seed },
            { value: 'preset', label: t.compare.preset },
          ]}
          onChange={p.onMode}
        />
        {mode === 'seed' && (
          <Choice
            name="compare-count"
            label={t.compare.count}
            value={String(count)}
            options={VARIATION_COUNTS.map((c) => ({ value: String(c), label: t.compare.countValue(c) }))}
            onChange={(v) => p.onCount(Number(v) as VariationCount)}
          />
        )}
      </div>
      <p className="text-center text-sm">
        {t.compare.hint} {p.selectable && t.compare.hintSelect}
      </p>

      <ul
        aria-label={mode === 'seed' ? t.compare.seed : t.compare.preset}
        className={cx(
          'mx-auto grid w-full grid-cols-[repeat(var(--cols),minmax(0,1fr))] gap-x-3.5 gap-y-3 phone:gap-x-2.5',
          'max-w-[max(calc(var(--cols)*7.5rem),calc(var(--cell)*var(--cols)))]',
          '[--cell:calc(max(var(--floor),min(60vh,100vh-12rem-var(--rows)*var(--under)))/var(--rows)*var(--ratio))]',
          '[--cols:var(--c)] [--floor:320px] [--rows:var(--r)] [--under:2.4rem]',
          'wide:[--cols:var(--wc)] wide:[--floor:240px] wide:[--rows:var(--wr)] wide:[--under:var(--wu)]',
        )}
        // 모든 줄이 화면 높이에 들어오게 그림 폭(--cell)을 정한다. --under는 줄마다 그림 아래에 드는 높이.
        // 칸은 이름이 보일 만큼은 넓다
        style={
          {
            '--ratio': ratio,
            '--c': cols,
            '--r': Math.ceil(cells.length / cols),
            '--wc': wideCols,
            '--wr': Math.ceil(cells.length / wideCols),
            '--wu': below ? '6.4rem' : aside ? '3.9rem' : '2.4rem',
          } as CSSProperties
        }
      >
        {cells.map((cell, i) => {
          const label = cellLabel(t, cell, i)
          // 숫자 키로 고를 수 있게 떨림 이름 앞에도 번호를 적는다
          const text = cell.preset ? `${i + 1}. ${label}` : label
          const current = isCurrentCell(cell, params, seed)
          const ready = !!frames[cell.key]?.length
          return (
            <li key={cell.key} className="relative min-w-0">
              <button
                type="button"
                aria-label={t.compare.apply(label)}
                aria-current={current || undefined}
                onPointerDown={() => startHold(cell.key)}
                onPointerUp={endHold}
                onPointerLeave={endHold}
                onPointerCancel={endHold}
                onContextMenu={(e) => e.preventDefault()}
                onClick={() => {
                  if (hold.current.long) hold.current.long = false
                  else p.onApply(i)
                }}
                className="group block w-full cursor-pointer touch-manipulation select-none text-center text-sm hover:text-ink aria-[current]:font-semibold aria-[current]:text-ink"
              >
                <span
                  className={cx(
                    'relative mx-auto block max-w-[var(--cell)] rounded-art outline-offset-[3px] outline-primary group-aria-[current]:outline group-aria-[current]:outline-2',
                    fit.background === 'transparent' && 'checker',
                    !ready && 'animate-pulse bg-surface motion-reduce:animate-none',
                  )}
                  style={{ aspectRatio: `${layout.boxW} / ${layout.boxH}` }}
                >
                  <canvas
                    ref={(el) => {
                      if (el) canvases.current.set(cell.key, el)
                      else canvases.current.delete(cell.key)
                    }}
                    className={cx('absolute inset-0 h-full w-full rounded-art', !ready && 'invisible')}
                  />
                  {(comparing === cell.key || p.showOriginal) && <Original image={image} params={fit} />}
                </span>
                <span className={cx('mt-1.5', aside ? 'grid min-h-11 content-center pl-11 text-left' : 'block', below && 'pb-11')}>
                  <span className="line-clamp-2 leading-snug">{current ? `${text} (${t.compare.current})` : text}</span>
                </span>
              </button>
              {p.selectable && (
                <label
                  className={cx(
                    'absolute grid h-11 w-11 cursor-pointer place-items-center',
                    below ? 'bottom-0 left-1/2 -translate-x-1/2' : aside ? 'bottom-0 left-0' : 'left-0 top-0',
                    // "원본" 표시와 겹치지 않게
                    comparing === cell.key && 'invisible',
                  )}
                >
                  <span className="grid h-7 w-7 place-items-center rounded-md bg-deep">
                    <input
                      type="checkbox"
                      checked={cell.selected}
                      onChange={() => p.onToggleSelect(cell.key)}
                      aria-label={t.compare.select(label)}
                      className="m-0 h-[18px] w-[18px] cursor-pointer accent-ink"
                    />
                  </span>
                </label>
              )}
            </li>
          )
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-center gap-x-2">
        <Button look="plain" onClick={p.onTogglePlay}>
          <PlayLabel playing={playing} />
        </Button>
        <Button
          look="plain"
          onClick={mode === 'seed' ? p.onReshuffle : p.onNewPattern}
          blocked={p.busy || !canMix(state)}
          title={mode === 'seed' ? t.compare.reshuffleTitle : t.compare.newPattern}
        >
          {t.compare.reshuffle}
        </Button>
        <span aria-hidden="true" className="mx-1.5 h-4 w-px bg-line" />
        <Button look="plain" onClick={p.onClose}>
          {t.compare.close}
        </Button>
      </div>
    </div>
  )
}
