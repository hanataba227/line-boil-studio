import { useId, useRef, useState, type CSSProperties, type PointerEvent } from 'react'

/** 손가락이 옆으로 이만큼 움직이면 화면을 미는 것이 아니라 값을 바꾸는 것으로 본다 */
const SLIDE_PX = 8

interface Props {
  label: string
  value: number
  limits: { min: number; max: number; step: number }
  /** 화면에 보이고 읽어 주는 값 (예: 1초에 8장) */
  text: string
  /** 양 끝이 뜻하는 것 */
  ends?: [string, string]
  hint?: string
  disabled?: boolean
  onChange: (value: number) => void
}

export function Range({ label, value: saved, limits, text, ends, hint, disabled, onChange }: Props) {
  const id = useId()
  // 휴대폰에서 슬라이더 위로 화면을 밀면 값이 바뀌지 않게,
  // 손가락을 옆으로 움직이거나 떼기 전까지는 값을 여기에만 둔다
  const [draft, setDraft] = useState<number | null>(null)
  const touch = useRef<{ x: number; y: number; value: number | null; scrolled: boolean } | null>(null)
  const value = draft ?? saved
  const finish = () => {
    const next = touch.current?.value ?? null
    touch.current = null
    setDraft(null)
    if (next !== null) onChange(next)
  }
  const onDown = (e: PointerEvent) => {
    touch.current = e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY, value: null, scrolled: false } : null
  }
  const onMove = (e: PointerEvent) => {
    const t = touch.current
    if (!t || t.scrolled) return
    const dx = Math.abs(e.clientX - t.x)
    // 비스듬히 미는 것은 아직 화면 스크롤일 수 있다
    if (dx > SLIDE_PX && dx > Math.abs(e.clientY - t.y)) finish()
  }
  const onUp = () => {
    if (touch.current && !touch.current.scrolled) finish()
  }
  // 브라우저가 화면 스크롤로 판단했다. 손가락을 뗄 때까지 오는 값은 버린다
  const onCancel = () => {
    if (!touch.current) return
    touch.current = { ...touch.current, value: null, scrolled: true }
    setDraft(null)
  }
  const change = (next: number) => {
    const t = touch.current
    if (!t) onChange(next)
    else if (!t.scrolled) {
      t.value = next
      setDraft(next)
    }
  }

  const fill = ((value - limits.min) / (limits.max - limits.min)) * 100
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-ink">
        <label htmlFor={id}>{label}</label>
        {/* 값은 슬라이더가 aria-valuetext로 읽어 준다 */}
        <span aria-hidden="true">{text}</span>
      </div>
      <input
        id={id}
        type="range"
        {...limits}
        value={value}
        disabled={disabled}
        aria-valuetext={text}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onCancel}
        onTouchEnd={() => touch.current?.scrolled && (touch.current = null)}
        onKeyDown={() => (touch.current = null)}
        onChange={(e) => change(Number(e.target.value))}
        className="range"
        style={{ '--fill': `${fill}%` } as CSSProperties}
      />
      {ends && (
        <div aria-hidden="true" className="-mt-2 flex justify-between text-sm">
          <span>{ends[0]}</span>
          <span>{ends[1]}</span>
        </div>
      )}
      {hint && (
        <p id={`${id}-hint`} className="text-sm">
          {hint}
        </p>
      )}
    </div>
  )
}
