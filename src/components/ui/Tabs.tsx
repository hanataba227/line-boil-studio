import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cx } from '../../utils/cx'

interface Props<T extends string> {
  label: string
  value: T
  tabs: { value: T; label: string }[]
  onChange: (value: T) => void
  /** 탭을 전체 너비로 나누지 않고 글자 너비만큼만 차지하게 한다 (넓은 구역에서) */
  fit?: boolean
  /** 고른 묶음의 내용 */
  children: ReactNode
}

/** 묶음 전환. 왼쪽·오른쪽 화살표, Home, End로 옮긴다 */
export function Tabs<T extends string>({ label, value, tabs, onChange, fit = false, children }: Props<T>) {
  const id = useId()
  const list = useRef<HTMLDivElement>(null)
  const onKeyDown = (e: KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.value === value)
    const next = { ArrowRight: (i + 1) % tabs.length, ArrowLeft: (i + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 }[
      e.key
    ]
    if (next === undefined) return
    e.preventDefault()
    onChange(tabs[next].value)
    ;(list.current?.children[next] as HTMLElement | undefined)?.focus()
  }
  return (
    <>
      <div ref={list} role="tablist" aria-label={label} onKeyDown={onKeyDown} className="flex border-b border-line">
        {tabs.map((t) => {
          const on = t.value === value
          return (
            <button
              key={t.value}
              id={`${id}-${t.value}`}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls={`${id}-panel`}
              tabIndex={on ? 0 : -1}
              onClick={() => onChange(t.value)}
              className={cx(
                '-mb-px min-h-11 cursor-pointer border-b-2 text-ui hover:text-ink',
                fit ? 'px-5 phone:flex-1 phone:px-1' : 'flex-1',
                on ? 'border-ink font-semibold text-ink' : 'border-transparent forced-colors:border-[Canvas]',
              )}
            >
              {t.label}
            </button>
          )
        })}
      </div>
      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${value}`}>
        {children}
      </div>
    </>
  )
}
