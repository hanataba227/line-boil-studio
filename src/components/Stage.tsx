import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import type { ImageFile, ProcessingParams } from '../types'
import { useLivePreview } from '../hooks/useLivePreview'
import type { HoldMask } from '../state/hold-mask'
import { SAMPLES, type SampleId } from '../samples'
import { cx } from '../utils/cx'
import { useT } from '../i18n'
import { Button } from './ui/Button'
import { Original } from './Original'
import { PlayLabel } from './PlayLabel'

/** 손가락으로 화면을 미는 것과 누르고 있는 것을 구분하는 시간 */
const TOUCH_HOLD_MS = 150

interface Props {
  image: ImageFile
  /** 보고 있는 샘플. 사용자의 그림이면 null */
  sample: SampleId | null
  params: ProcessingParams
  seed: number
  hold: HoldMask
  playing: boolean
  /** 키보드로 원본을 보는 중 */
  showOriginal: boolean
  /** 파일을 끌어오는 중 */
  dragging: boolean
  /** 그림이 화면 위로 벗어나면 작은 미리보기를 붙인다 (세부 설정이 아래로 펼쳐져 있을 때) */
  mini: boolean
  /** 비교 화면. 있으면 그림 자리에 대신 보여 준다 */
  compare: ReactNode
  onTogglePlay: () => void
  onReroll: () => void
  onSample: (id: SampleId) => void
  onError: (message: string | null) => void
}

/** 그림 한 장과 그 아래 한 줄 */
export default function Stage(p: Props) {
  const { image, params, sample, onError } = p
  const t = useT()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const miniRef = useRef<HTMLCanvasElement>(null)
  const comparing = !!p.compare

  // ── 작은 미리보기: 떨림을 다시 계산하지 않고 큰 캔버스를 베낀다 ──────
  const [away, setAway] = useState(false)
  const mini = p.mini && away && !comparing
  const copy = useCallback(() => {
    const from = canvasRef.current
    const to = miniRef.current
    if (!from || !to || !from.width) return
    const height = 300
    const width = Math.round((from.width / from.height) * height)
    if (to.width !== width || to.height !== height) {
      to.width = width
      to.height = height
    }
    const ctx = to.getContext('2d')
    ctx?.clearRect(0, 0, width, height)
    ctx?.drawImage(from, 0, 0, width, height)
  }, [])
  useEffect(() => {
    const box = boxRef.current
    if (!box || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      (entries) => {
        const e = entries[entries.length - 1]
        setAway(!e.isIntersecting && e.boundingClientRect.top < 0)
      },
      { threshold: 0.35 },
    )
    io.observe(box)
    return () => io.disconnect()
  }, [])
  useEffect(() => {
    if (!mini) return
    copy()
    document.documentElement.dataset.mini = ''
    return () => {
      delete document.documentElement.dataset.mini
    }
  }, [mini, copy])

  // ── 확대: 같은 무늬를 더 높은 해상도로 만들고 끌어서 옮긴다 ─────────
  const [zoomed, setZoomed] = useState(false)
  const zoom = zoomed && !sample
  useEffect(() => setZoomed(false), [image])

  const error = useLivePreview(canvasRef, image, params, p.seed, {
    playing: p.playing && !comparing,
    zoomed: zoom,
    hold: p.hold,
    onDraw: copy,
  })
  useEffect(() => onError(error), [error, onError])

  const panned = useRef(false)
  useEffect(() => {
    const box = boxRef.current
    const canvas = canvasRef.current
    if (!zoom || !box || !canvas) return
    panned.current = false
    // 확대 직후(캔버스가 커지면) 가운데부터. 사용자가 옮긴 뒤에는 그대로 둔다
    const center = () => {
      if (panned.current) return
      box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2
      box.scrollTop = (box.scrollHeight - box.clientHeight) / 2
    }
    center()
    const ro = new ResizeObserver(center)
    ro.observe(canvas)
    return () => ro.disconnect()
  }, [zoom])

  // ── 누르고 있는 동안 원본 ─────────────────────────────────────
  const [original, setOriginal] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null)
  const release = useCallback(() => {
    clearTimeout(timer.current)
    drag.current = null
    setOriginal(false)
  }, [])
  useEffect(() => release, [release, comparing])

  const onArtDown = (e: PointerEvent<HTMLDivElement>) => {
    // 끌고 있는 동안 닿은 두 번째 손가락은 무시한다
    if (e.button || drag.current) return
    // 두 번째 손가락이 닿으면 첫 손가락의 타이머가 남지 않게
    clearTimeout(timer.current)
    if (zoom) {
      const box = e.currentTarget
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, left: box.scrollLeft, top: box.scrollTop }
      box.setPointerCapture?.(e.pointerId)
    } else if (e.pointerType === 'touch') {
      timer.current = setTimeout(() => setOriginal(true), TOUCH_HOLD_MS)
    } else setOriginal(true)
  }
  const onArtMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    panned.current = true
    e.currentTarget.scrollLeft = d.left - (e.clientX - d.x)
    e.currentTarget.scrollTop = d.top - (e.clientY - d.y)
  }
  const onArtUp = (e: PointerEvent) => {
    if (!drag.current || drag.current.id === e.pointerId) release()
  }
  const clear = params.background === 'transparent'

  return (
    <section
      aria-label={t.stage.region}
      className={cx(
        'isolate grid min-w-0 grid-cols-[minmax(0,1fr)] content-center justify-items-center wide:content-start',
        // 스크롤해도 따라오지 않고 첫 화면의 제자리에 있다. 높이를 고정하지 않는다 — 내용이 더 크면 위로 넘쳐 잘린다
        'wide:min-h-[min(calc(100vh-4.5rem),900px)]',
        comparing ? 'wide:pb-4' : 'wide:pb-10',
        'low:min-h-0 low:pb-0',
        // 넓은 화면: 그림은 오른쪽의 제목 위쪽부터 버튼 아래쪽까지(1~2행), 그 밑의 줄은 버튼 아래 문장과 같은 줄(3행)
        'roomy:row-span-4 roomy:min-h-0 roomy:content-start roomy:gap-y-1 roomy:pb-0',
        !comparing && 'roomy:grid-rows-subgrid',
        // 작은 미리보기가 아래쪽 칩들보다 위에 오게 한다
        mini && 'relative z-20',
      )}
    >
      {p.compare}
      {/* 넓은 화면에서는 이 칸의 높이를 오른쪽 내용이 정하고, 그림은 그 안에 맞춘다 (100cqh) */}
      <div
        className={cx(
          'grid w-full min-w-0 grid-cols-[minmax(0,1fr)] justify-items-center',
          // 그림 위쪽을 제목 글자의 위쪽에 맞춘다 (제목 칸보다 0.5rem 아래)
          'wide:pt-[calc(min(3vh,2.5rem)+0.5rem)] low:pt-0',
          'roomy:row-span-2 roomy:place-items-center roomy:pt-2 roomy:[container-type:size]',
          comparing && 'hidden',
        )}
      >
        <div
          ref={boxRef}
          onPointerDown={onArtDown}
          onPointerMove={onArtMove}
          onPointerUp={onArtUp}
          onPointerLeave={zoom ? undefined : release}
          onPointerCancel={onArtUp}
          onContextMenu={(e) => e.preventDefault()}
          title={zoom ? t.stage.zoomTitle : undefined}
          className={cx(
            'relative select-none leading-[0]',
            comparing && 'hidden',
            zoom
              ? 'h-[min(66vh,680px)] w-full cursor-grab touch-none overflow-auto rounded-art active:cursor-grabbing roomy:h-[100cqh] narrow:h-[max(180px,min(42vh,100vh-548px))]'
              : 'cursor-pointer touch-pan-y',
            p.dragging && 'outline-dashed outline-2 outline-offset-8 outline-primary',
          )}
        >
          {/* 그림 뒤의 은은한 빛. 휴대폰에서는 화면을 옆으로 넓히지 않게 좁게 둔다 */}
          {!zoom && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-[-45%] bottom-0 top-[-14%] -z-10 bg-[radial-gradient(closest-side,rgb(var(--glow)),transparent)] narrow:inset-x-[-6%] narrow:top-[-12%]"
            />
          )}
          <div className={cx('relative', zoom && 'mx-auto w-fit')}>
            <canvas
              ref={canvasRef}
              role="img"
              aria-label={t.stage.canvasLabel}
              width={640}
              height={800}
              className={cx(
                'block rounded-art',
                zoom
                  ? 'max-w-none'
                  : 'max-h-[min(66vh,680px)] max-w-full shadow-[0_18px_44px_rgb(var(--deep)/0.33)] roomy:max-h-[100cqh] roomy:max-w-[100cqw] narrow:max-h-[max(180px,min(42vh,100vh-548px))]',
                clear && 'checker',
                error && 'invisible',
              )}
            />
            {(original || p.showOriginal) && <Original image={image} params={params} />}
          </div>
        </div>
      </div>

      <div
        className={cx(
          'mt-4 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 phone:gap-x-0 roomy:mt-0 roomy:self-start narrow:mt-2',
          comparing && 'hidden',
        )}
      >
        <Button look="plain" onClick={p.onTogglePlay}>
          <PlayLabel playing={p.playing} />
        </Button>
        <Button look="plain" onClick={p.onReroll} title={t.stage.rerollTitle}>
          {t.stage.reroll}
        </Button>
        <span aria-hidden="true" className="mx-1.5 h-4 w-px bg-line phone:mx-0.5 tiny:hidden" />
        {sample ? (
          <div role="group" aria-label={t.stage.samples} className="flex">
            {SAMPLES.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-label={t.stage.sample(t.samples[s.id])}
                aria-pressed={s.id === sample}
                onClick={() => p.onSample(s.id)}
                className="group grid h-11 w-11 cursor-pointer place-items-center"
              >
                <img
                  src={s.image.dataUrl}
                  alt=""
                  className="h-[38px] w-[30px] rounded-[3px] object-cover opacity-55 outline-2 outline-offset-2 outline-ink group-hover:opacity-100 group-aria-pressed:opacity-100 group-aria-pressed:outline"
                />
              </button>
            ))}
          </div>
        ) : (
          <Button look="plain" onClick={() => setZoomed((z) => !z)} title={t.stage.zoomTitle}>
            {zoom ? t.stage.zoomOut : t.stage.zoomIn}
          </Button>
        )}
      </div>

      {mini && (
        <div
          aria-hidden="true"
          className="fixed inset-x-0 top-0 z-20 hidden place-items-center border-b border-line bg-bg p-2 mini:grid"
        >
          <canvas ref={miniRef} className={cx('h-[150px] max-w-[90vw] rounded-art object-contain', clear && 'checker')} />
        </div>
      )}
    </section>
  )
}
