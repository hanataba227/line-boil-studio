import { useEffect, useRef, useState } from 'react'

interface ThumbProps {
  frames?: ImageData[]
  fps: number
  playing: boolean
}

/** 프리셋 썸네일 — 평소엔 첫 프레임, playing이면 프리셋 fps로 재생 */
export function PresetThumb({ frames, fps, playing }: ThumbProps) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || !frames?.length) return
    canvas.width = frames[0].width
    canvas.height = frames[0].height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    let i = 0
    ctx.putImageData(frames[0], 0, 0)
    if (!playing || frames.length < 2) return
    const id = setInterval(() => {
      i = (i + 1) % frames.length
      ctx.putImageData(frames[i], 0, 0)
    }, 1000 / fps)
    return () => clearInterval(id)
  }, [frames, fps, playing])

  return (
    <span className="relative block w-14 h-14 shrink-0 rounded-md overflow-hidden border border-line bg-surface" aria-hidden="true">
      {frames?.length ? (
        <canvas ref={ref} className="w-full h-full" />
      ) : (
        <span className="absolute inset-0 bg-surface-muted animate-pulse" />
      )}
    </span>
  )
}

interface CardProps {
  name: string
  desc?: string
  frames?: ImageData[]
  fps: number
  active: boolean
  onSelect: () => void
  ariaLabel: string
  className?: string
}

/** 썸네일이 붙은 프리셋 버튼. 마우스를 올리거나 길게 누르거나 키보드로 포커스하면 그 카드만 재생 */
export default function PresetCard({ name, desc, frames, fps, active, onSelect, ariaLabel, className = '' }: CardProps) {
  const [playing, setPlaying] = useState(false)
  const start = () => setPlaying(true)
  const stop = () => setPlaying(false)

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-label={ariaLabel}
      aria-pressed={active}
      onMouseEnter={start}
      onMouseLeave={stop}
      onFocus={start}
      onBlur={stop}
      onPointerDown={(e) => e.pointerType !== 'mouse' && start()}
      onPointerUp={(e) => e.pointerType !== 'mouse' && stop()}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      className={[
        'flex items-center gap-2.5 p-1.5 pr-2 rounded-lg border text-left cursor-pointer transition-colors duration-200',
        active ? 'border-brand bg-brand-subtle' : 'border-line bg-surface hover:border-brand',
        className,
      ].join(' ')}
    >
      <PresetThumb frames={frames} fps={fps} playing={playing} />
      <span className="min-w-0">
        <span className={['block text-xs font-semibold truncate', active ? 'text-brand' : 'text-ink-strong'].join(' ')}>
          {name}
        </span>
        {desc && <span className="block text-caption text-ink-muted truncate">{desc}</span>}
      </span>
    </button>
  )
}
