import { useEffect, useRef, useState } from 'react'
import type { PresetId, StrengthLevel } from '../types'
import { PRESETS, STRENGTH_LEVELS } from '../constants/presets'
import { cx } from '../utils/cx'
import { useT } from '../i18n'
import { Button } from './ui/Button'
import { Choice } from './ui/Choice'

/** 고른 줄에 그리는 선: [높이, 굽이 수] — 떨림마다 성격이 다르게 보이게 */
const CURVES: Record<PresetId, [height: number, bends: number]> = {
  subtle: [4, 8],
  soft: [5, 4],
  bold: [14, 6],
  'line-only': [7, 7],
  flow: [12, 2],
  text: [3, 9],
  rough: [9, 13],
}

function curve([height, bends]: [number, number], shape: number): string {
  const step = 50 / bends
  let d = 'M3 10'
  for (let i = 1; i <= bends; i++) {
    const y = 10 + (i % 2 ? -height : height) * (1 + (((i + shape) % 3) - 1) * 0.25)
    d += `Q${(3 + step * (i - 0.5)).toFixed(1)} ${y.toFixed(1)} ${(3 + step * i).toFixed(1)} 10`
  }
  return d
}

function WobbleLine({ id, playing }: { id: PresetId; playing: boolean }) {
  const [shape, setShape] = useState(0)
  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => setShape((s) => (s + 1) % 3), 150)
    return () => clearInterval(timer)
  }, [playing])
  return (
    <svg
      viewBox="0 0 56 20"
      aria-hidden="true"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-14 fill-none stroke-primary stroke-[2.5] short:hidden narrow:hidden"
    >
      <path d={curve(CURVES[id], shape)} />
    </svg>
  )
}

interface ListProps {
  active: PresetId | null
  playing: boolean
  onSelect: (id: PresetId) => void
}

/** 떨림 7종. 넓은 화면은 세로 목록, 좁은 화면은 옆으로 미는 한 줄 */
export function PresetList({ active, playing, onSelect }: ListProps) {
  const t = useT()
  const list = useRef<HTMLDivElement>(null)

  // 옆으로 미는 줄에서 고른 것이 화면 밖에 있지 않게 (페이지는 움직이지 않는다)
  useEffect(() => {
    const box = list.current
    const row = box?.querySelector<HTMLElement>('input:checked')?.parentElement
    if (box && row) box.scrollLeft = row.offsetLeft - (box.clientWidth - row.offsetWidth) / 2
  }, [active])

  return (
    <div
      ref={list}
      role="radiogroup"
      aria-label={t.wobbles.list}
      className={cx(
        'relative border-t border-line short:grid short:grid-cols-2',
        'narrow:order-1 narrow:-mx-5 narrow:flex narrow:gap-2 narrow:overflow-x-auto narrow:border-0 narrow:px-5 narrow:pb-2 narrow:pt-1 narrow:[scrollbar-width:none]',
      )}
    >
      {PRESETS.map(({ id }) => {
        const on = id === active
        const { name, desc } = t.presets[id]
        return (
          <label
            key={id}
            className={cx(
              'group relative grid min-h-11 cursor-pointer grid-cols-[6.5rem_1fr_3.5rem] items-center border-b border-line px-3 text-sm',
              'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-focus',
              'short:grid-cols-1 narrow:block narrow:flex-none narrow:rounded narrow:border narrow:px-4 narrow:py-2',
              on ? 'bg-surface narrow:border-ink narrow:bg-ink' : 'narrow:border-line-strong',
            )}
          >
            <input
              type="radio"
              name="wobble"
              value={id}
              checked={on}
              onChange={() => onSelect(id)}
              aria-label={`${name}, ${desc}`}
              className="absolute inset-0 m-0 h-full w-full cursor-pointer opacity-0"
            />
            <span className={cx('text-list', on ? 'font-semibold text-ink narrow:text-deep' : 'group-hover:text-ink')}>
              {name}
            </span>
            <span className="short:hidden narrow:hidden">{desc}</span>
            {on && <WobbleLine id={id} playing={playing} />}
          </label>
        )
      })}
    </div>
  )
}

interface StrengthProps {
  active: PresetId | null
  level: StrengthLevel | null
  /** 지금 설정과 같은 내 프리셋 이름 */
  mine: string | null
  /** 예전 계산을 쓰는 중 */
  old: boolean
  onLevel: (level: StrengthLevel) => void
  onModernize: () => void
}

/** 떨림 목록 바로 아래의 세기 줄. 고른 떨림이 없으면 지금 상태를 알려 준다 */
export function Strength({ active, level, mine, old, onLevel, onModernize }: StrengthProps) {
  const t = useT()
  const recommended = PRESETS.find((p) => p.id === active)?.recommended
  return (
    <div className="flex min-h-[3.75rem] items-center gap-3 border-b border-line px-3 py-2 narrow:order-1 narrow:-mt-2 narrow:min-h-11 narrow:border-0 narrow:p-0">
      {active && recommended ? (
        <>
          <p className="min-w-[5.75rem] shrink-0 leading-tight text-ink narrow:min-w-0">
            {t.wobbles.level}
            <span className="block text-sm leading-tight text-ink-body">
              {t.wobbles.recommended(t.wobbles.levels[recommended])}
            </span>
          </p>
          <Choice
            name="level"
            label={t.wobbles.level}
            value={level}
            options={STRENGTH_LEVELS.map((l) => ({
              value: l,
              label: t.wobbles.levels[l],
              name: l === recommended ? t.wobbles.levelRecommended(t.wobbles.levels[l]) : undefined,
            }))}
            onChange={onLevel}
            className="flex-1"
          />
        </>
      ) : (
        <p className="text-sm">
          {(mine || !old) && <span className="text-ink">{mine ? t.wobbles.mine(mine) : t.wobbles.custom} </span>}
          {old && (
            <>
              {t.wobbles.oldCalc}{' '}
              <Button look="link" onClick={onModernize}>
                {t.wobbles.oldCalcSwitch}
              </Button>
            </>
          )}
        </p>
      )}
    </div>
  )
}
