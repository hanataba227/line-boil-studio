/**
 * 변형 보기 그리드 (V1–V8)
 *
 * - 칸들은 하나의 타이머로 함께 재생된다 (같은 시각 → 칸마다 자기 fps로 프레임 계산)
 * - 칸을 누르면 적용, 길게 누르고 있으면 원본, 왼쪽 위 체크로 받을 칸 선택
 */

import { useEffect, useRef, useState } from 'react'
import type { ImageFile, ProcessingParams } from '../types'
import type { VariationFrames } from '../hooks/useVariationFrames'
import {
  VARIATION_COUNTS,
  cellParams,
  isCurrentCell,
  type VariationCell,
  type VariationCount,
  type VariationMode,
  type VariationState,
} from '../state/variations'
import { useT, type Messages } from '../i18n'
import { canvasLayout } from '../engine/canvas'
import { originalStyle } from './original-style'
import { CHECKER_STYLE } from './checker'

const HOLD_MS = 350

interface Props {
  imageFile: ImageFile
  params: ProcessingParams
  seed: number
  state: VariationState
  frames: VariationFrames
  playing: boolean
  busy: boolean
  onApply: (index: number) => void
  onToggleSelect: (key: string) => void
  onMode: (mode: VariationMode) => void
  onCount: (count: VariationCount) => void
  onReshuffle: () => void
  onNewPattern: () => void
  onDownload: () => void
}

function cellLabel(t: Messages, cell: VariationCell, index: number): string {
  if (!cell.preset) return t.variations.pattern(index + 1)
  return cell.preset.kind === 'builtin' ? t.presets[cell.preset.id].name : cell.preset.preset.name
}

function Segment<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={[
              'rounded-md border px-2 py-1 text-caption transition-colors duration-200 cursor-pointer',
              active ? 'border-brand bg-brand-subtle text-brand' : 'border-line text-ink-secondary hover:border-brand',
            ].join(' ')}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export default function VariationGrid({
  imageFile,
  params,
  seed,
  state,
  frames,
  playing,
  busy,
  onApply,
  onToggleSelect,
  onMode,
  onCount,
  onReshuffle,
  onNewPattern,
  onDownload,
}: Props) {
  const t = useT()
  const { mode, count, cells } = state
  const selected = cells.filter((c) => c.selected).length
  const transparentBg = params.background === 'transparent'
  const layout = canvasLayout(imageFile.width, imageFile.height, params)
  const aspect = `${layout.boxW} / ${layout.boxH}`

  // ── 함께 재생 ───────────────────────────────────────────
  const canvases = useRef(new Map<string, HTMLCanvasElement>())
  const latest = useRef({ cells, frames, params, playing })
  latest.current = { cells, frames, params, playing }
  useEffect(() => {
    let clock = 0
    let last = performance.now()
    const drawn = new Map<string, { frames: ImageData[]; idx: number; canvas: HTMLCanvasElement }>()
    const raf =
      typeof requestAnimationFrame === 'function'
        ? requestAnimationFrame
        : (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 16) as unknown as number
    const caf = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : (id: number) => clearTimeout(id)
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
        const fps = cellParams(cell, cur.params).fps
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
          // 한 칸이 실패해도 재생은 계속
        }
      }
      id = raf(tick)
    }
    id = raf(tick)
    return () => caf(id)
  }, [])

  // ── 누르면 적용, 길게 누르면 원본 ──────────────────────────
  const [comparing, setComparing] = useState<string | null>(null)
  const hold = useRef<{ timer: ReturnType<typeof setTimeout> | null; long: boolean }>({ timer: null, long: false })
  const startHold = (key: string) => {
    hold.current.long = false
    if (hold.current.timer) clearTimeout(hold.current.timer)
    hold.current.timer = setTimeout(() => {
      hold.current.long = true
      setComparing(key)
    }, HOLD_MS)
  }
  const endHold = () => {
    if (hold.current.timer) clearTimeout(hold.current.timer)
    hold.current.timer = null
    setComparing(null)
  }
  useEffect(() => endHold, [])

  const cols = cells.length <= 4 ? 'grid-cols-2' : 'grid-cols-2 md:grid-cols-3'

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segment
          label={t.variations.modeGroup}
          value={mode}
          options={[
            { value: 'seed' as const, label: t.variations.seedMode },
            { value: 'preset' as const, label: t.variations.presetMode },
          ]}
          onChange={onMode}
        />
        {mode === 'seed' && (
          <Segment
            label={t.variations.countGroup}
            value={count}
            options={VARIATION_COUNTS.map((c) => ({ value: c, label: String(c) }))}
            onChange={onCount}
          />
        )}
      </div>

      <div className="relative">
        <ul className={`grid ${cols} gap-2`} aria-label={mode === 'seed' ? t.variations.seedMode : t.variations.presetMode}>
          {cells.map((cell, i) => {
            const label = cellLabel(t, cell, i)
            const current = isCurrentCell(cell, params, seed)
            const ready = !!frames[cell.key]?.length
            return (
              <li
                key={cell.key}
                className={[
                  'relative rounded-lg border overflow-hidden bg-surface',
                  current ? 'border-brand ring-1 ring-brand' : cell.selected ? 'border-brand' : 'border-line',
                ].join(' ')}
              >
                <button
                  type="button"
                  aria-label={t.variations.apply(label)}
                  title={t.variations.hint}
                  onPointerDown={() => startHold(cell.key)}
                  onPointerUp={endHold}
                  onPointerLeave={endHold}
                  onPointerCancel={endHold}
                  onContextMenu={(e) => e.preventDefault()}
                  onClick={() => {
                    if (hold.current.long) {
                      hold.current.long = false
                      return
                    }
                    onApply(i)
                  }}
                  className="relative block w-full cursor-pointer select-none touch-manipulation focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  style={{ aspectRatio: aspect, ...(transparentBg ? CHECKER_STYLE : {}) }}
                >
                  <canvas
                    ref={(el) => {
                      if (el) canvases.current.set(cell.key, el)
                      else canvases.current.delete(cell.key)
                    }}
                    className={['absolute inset-0 w-full h-full', ready ? '' : 'invisible'].join(' ')}
                  />
                  {!ready && <span className="absolute inset-0 bg-surface-strong animate-pulse" aria-hidden />}
                  {comparing === cell.key && (
                    <span className="absolute inset-0 overflow-hidden bg-surface-muted">
                      <img
                        src={imageFile.dataUrl}
                        alt={t.preview.compareAlt}
                        className="absolute max-w-none"
                        style={originalStyle(layout, imageFile)}
                        draggable={false}
                      />
                    </span>
                  )}
                </button>
                <label className="absolute top-1 left-1 flex items-center justify-center w-6 h-6 rounded bg-surface/90 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cell.selected}
                    onChange={() => onToggleSelect(cell.key)}
                    aria-label={t.variations.select(label)}
                    className="accent-brand cursor-pointer"
                  />
                </label>
                {current && (
                  <span className="absolute top-1 right-1 text-micro font-semibold bg-brand text-white px-1.5 py-0.5 rounded">
                    {t.variations.current}
                  </span>
                )}
                <p className="flex items-center gap-1 px-2 py-1 text-caption text-ink-secondary border-t border-line">
                  {i < 9 && <span className="text-micro text-ink-faint">{i + 1}</span>}
                  <span className="truncate">{label}</span>
                </p>
              </li>
            )
          })}
        </ul>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={mode === 'seed' ? onReshuffle : onNewPattern}
          disabled={busy || (mode === 'seed' && selected === cells.length)}
          className="text-caption text-ink-muted hover:text-brand cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
        >
          {mode === 'seed' ? t.variations.reshuffle : t.variations.newPattern}
        </button>
        <button
          type="button"
          onClick={onDownload}
          disabled={busy || selected === 0}
          className={[
            'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors duration-200',
            busy || selected === 0
              ? 'bg-surface-strong text-ink-subtle cursor-not-allowed'
              : 'bg-brand text-white hover:bg-brand-hover active:bg-brand-active cursor-pointer',
          ].join(' ')}
        >
          {t.variations.download(selected)}
        </button>
      </div>
    </div>
  )
}
