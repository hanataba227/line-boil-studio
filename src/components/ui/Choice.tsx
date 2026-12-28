import type { ReactNode } from 'react'
import { cx } from '../../utils/cx'

export interface ChoiceOption<T extends string> {
  value: T
  label: ReactNode
  /** 화면에 보이는 글자와 읽어 주는 이름이 다를 때 */
  name?: string
}

interface Props<T extends string> {
  /** 같은 화면에서 겹치지 않는 이름 */
  name: string
  label: string
  value: T | null
  options: ChoiceOption<T>[]
  onChange: (value: T) => void
  /** 묶음을 설명하는 글의 id */
  describedBy?: string
  className?: string
}

/** 하나만 고르는 칩 묶음. 진짜 라디오라 화살표 키로 옮겨 다닌다 */
export function Choice<T extends string>({ name, label, value, options, onChange, describedBy, className }: Props<T>) {
  return (
    <div role="radiogroup" aria-label={label} aria-describedby={describedBy} className={cx('flex flex-wrap gap-1.5', className)}>
      {options.map((o) => (
        <label key={o.value} className="group relative flex-auto">
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            onChange={() => onChange(o.value)}
            aria-label={o.name}
            className="peer absolute inset-0 m-0 h-full w-full cursor-pointer opacity-0"
          />
          <span
            className={cx(
              'grid min-h-11 place-items-center rounded border border-line-strong px-3 text-center text-ui',
              'group-hover:bg-surface peer-checked:border-ink peer-checked:bg-ink peer-checked:font-semibold peer-checked:text-deep',
              'peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus',
            )}
          >
            {o.label}
          </span>
        </label>
      ))}
    </div>
  )
}
