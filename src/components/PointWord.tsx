import { useEffect, useRef, useState } from 'react'
import { WORDS } from '../assets/words'
import { DEFAULT_PARAMS, PRESETS } from '../constants/presets'
import { renderPreviewFrames } from '../engine/frame-client'
import { buildSpec } from '../engine/spec'
import { useT } from '../i18n'

const PARAMS = { ...DEFAULT_PARAMS, ...PRESETS.find((p) => p.id === 'bold')!.levels.mid }
const SEED = 3

/** 붓글씨 한 단어. 제품의 떨림 계산을 그대로 쓴다. 계산이 끝나기 전에는 멈춘 윤곽선을 보여 준다 */
export default function PointWord({ playing }: { playing: boolean }) {
  const t = useT()
  const { w, h, d } = WORDS[t.lang]
  const ref = useRef<HTMLCanvasElement>(null)
  const [frames, setFrames] = useState<ImageData[] | null>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || typeof Path2D === 'undefined') return
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    ctx.clearRect(0, 0, w, h)
    ctx.fillStyle = getComputedStyle(canvas).color
    ctx.fill(new Path2D(d))
    const ctrl = new AbortController()
    renderPreviewFrames(ctx.getImageData(0, 0, w, h), buildSpec(PARAMS, w, h, 1), SEED, { signal: ctrl.signal })
      .then(setFrames)
      .catch(() => {
        // 장식이므로 실패하면 멈춘 글자로 둔다
      })
    return () => ctrl.abort()
  }, [w, h, d])

  useEffect(() => {
    const ctx = frames && ref.current?.getContext('2d')
    if (!ctx || !playing) return
    let i = 0
    const id = setInterval(() => ctx.putImageData(frames[i++ % frames.length], 0, 0), 1000 / PARAMS.fps)
    return () => clearInterval(id)
  }, [frames, playing])

  return (
    <canvas
      ref={ref}
      width={w}
      height={h}
      aria-hidden="true"
      className="mb-2.5 -ml-2 block h-[clamp(4rem,10vh,7rem)] w-auto text-ink narrow:mb-1 narrow:-ml-1 narrow:h-[4.5rem]"
    />
  )
}
