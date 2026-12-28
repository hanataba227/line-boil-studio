/**
 * 떨지 않을 곳 칠하기 — 화면 전체 창
 *
 * - 한 손가락과 마우스는 칠하기, 두 손가락은 확대·이동. 두 번째 손가락이 닿으면 그리던 획은 없던 일로 한다.
 * - 펜을 한 번 쓰면 손가락은 옮기기만 한다. 펜으로 긋는 동안 닿은 손바닥은 무시한다. 펜 뒤쪽은 지우개다.
 * - 키보드: 화살표로 옮기고 Enter로 찍고 Shift+화살표로 칠한다. X, [ ], Ctrl+Z, Space, Esc.
 * - 칠하는 동안에도 떨린다. 닫아도 칠한 것은 남는다.
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react'
import type { ImageFile, ProcessingParams } from '../../types'
import { canvasLayout } from '../../engine/canvas'
import { useHoldVersion } from '../../hooks/useHoldVersion'
import { useLivePreview } from '../../hooks/useLivePreview'
import type { HoldMask, Point } from '../../state/hold-mask'
import { cx } from '../../utils/cx'
import { ownsSpace } from '../../utils/focus'
import { useT } from '../../i18n'
import { Button } from '../ui/Button'
import { HoldMark } from './mark'
import { FIT, clampView, focusView, isZoomed, placePlate, zoomView, type View } from './view'

/** 칠하는 지름 (화면 px)과 버튼에 그릴 점 */
const SIZES = [14, 32, 72]
const DOTS = [6, 12, 20]
/** 여는 버튼을 두 번 누른 것의 두 번째가 그림에 닿지 않게 한다 (ms) */
const SETTLE = 350
/** "옮기기"에서 화살표 한 번에 옮기는 거리 (화면 px) */
const PAN = 48
/** 펜 뒤쪽 지우개 (PointerEvent.buttons) */
const PEN_ERASER = 32
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

type Tool = 'paint' | 'erase' | 'move'

interface Props {
  image: ImageFile
  params: ProcessingParams
  seed: number
  playing: boolean
  hold: HoldMask
  /** 닫은 뒤 포커스가 돌아갈 부품 */
  returnTo: RefObject<HTMLElement | null>
  onTogglePlay: () => void
  onClose: () => void
}

function Pick({ on, className, ...rest }: { on: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={cx(
        'grid min-h-11 min-w-11 flex-auto cursor-pointer place-items-center whitespace-nowrap rounded border px-3 text-ui forced-colors:aria-pressed:outline forced-colors:aria-pressed:outline-2 phone:px-1.5',
        on ? 'border-ink bg-ink font-semibold text-deep' : 'border-line-strong hover:bg-surface',
        className,
      )}
      {...rest}
    />
  )
}

export default function HoldScreen({ image, params, seed, playing, hold, returnTo, onTogglePlay, onClose }: Props) {
  const t = useT()
  const s = t.hold
  useHoldVersion(hold)
  const { full } = hold.stats

  const [tool, setTool] = useState<Tool>('paint')
  const [size, setSize] = useState(SIZES[1])
  const [view, setView] = useState<View>(FIT)
  const [box, setBox] = useState({ w: 0, h: 0 })
  /** 칠할 자리 (그림 영역 px). 키보드로 옮기거나 마우스를 올렸을 때 보인다 */
  const [cursor, setCursor] = useState<Point | null>(null)
  const zoomed = isZoomed(view)
  const areaRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (zoomed || tool !== 'move') return
    setTool('paint')
    // "옮기기" 버튼이 포커스를 가진 채 사라졌다
    if (document.activeElement === document.body) areaRef.current?.focus({ preventScroll: true })
  }, [zoomed, tool])
  const artRef = useRef<HTMLCanvasElement>(null)
  const markRef = useRef<HTMLCanvasElement>(null)
  const openedAt = useRef(0)
  useEffect(() => {
    const opener = returnTo.current
    openedAt.current = performance.now()
    areaRef.current?.focus({ preventScroll: true })
    return () => opener?.focus({ preventScroll: true })
  }, [returnTo])

  useLivePreview(artRef, image, params, seed, { playing, zoomed, hold })

  useLayoutEffect(() => {
    const el = areaRef.current
    if (!el) return
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // 화면을 돌리면 그림이 화면 밖에 남지 않게 한다
  const plate = canvasLayout(image.width, image.height, params)
  useEffect(() => {
    setView((v) => clampView(canvasLayout(image.width, image.height, params), box, v))
  }, [image, params, box])

  const at = placePlate(plate, box, view)
  const latest = useRef({ at, box, plate })
  latest.current = { at, box, plate }

  // ── 칠한 곳 표시 ──
  const mark = useMemo(() => new HoldMark(hold), [hold])
  const drawMark = useCallback(() => {
    const canvas = markRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const { at, box, plate } = latest.current
    const dpr = window.devicePixelRatio || 1
    const w = Math.round(box.w * dpr)
    const h = Math.round(box.h * dpr)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    const k = at.scale * dpr
    mark.draw(
      ctx,
      { x: at.left * dpr + plate.x * k, y: at.top * dpr + plate.y * k, w: image.width * k, h: image.height * k },
      { x: at.left * dpr, y: at.top * dpr, w: at.w * dpr, h: at.h * dpr },
      dpr,
    )
  }, [mark, image])
  useLayoutEffect(drawMark, [drawMark, at.left, at.top, at.w, box])
  useEffect(() => {
    let raf = 0
    const off = hold.subscribe((rect) => {
      mark.update(rect)
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(drawMark)
    })
    return () => {
      off()
      cancelAnimationFrame(raf)
    }
  }, [hold, mark, drawMark])

  // ── 칠하기 ──
  const stroke = useRef<{ id: number; last: Point; erase: boolean; radius: number } | null>(null)
  /** Shift+화살표를 누르고 있는 동안은 한 획이다 */
  const keyStroke = useRef(false)
  const endKeyStroke = () => {
    if (!keyStroke.current) return
    keyStroke.current = false
    hold.end()
  }
  /** 마지막으로 칠한 곳 (원본 px). 확대 버튼이 이곳을 가운데에 둔다 */
  const lastAt = useRef<Point | null>(null)
  const toImage = (p: Point): Point => {
    const { at, plate } = latest.current
    return { x: (p.x - at.left) / at.scale - plate.x, y: (p.y - at.top) / at.scale - plate.y }
  }
  const radius = size / 2 / at.scale
  const line = (from: Point, to: Point, r: number, erase: boolean) => {
    hold.line(from, to, r, erase)
    lastAt.current = to
  }
  const cancelStroke = () => {
    if (!stroke.current) return
    stroke.current = null
    hold.cancel()
    setCursor(null)
  }
  // 칠하는 중에 창이 닫히면(뒤로 가기) 그때까지 칠한 것을 남긴다
  useEffect(() => () => hold.end(), [hold])

  // ── 손가락, 펜, 마우스 ──
  const down = useRef(new Map<number, Point>())
  /** 확대·이동을 시작한 때. gap은 두 손가락 사이, 0이면 옮기기만 */
  const grab = useRef<{ gap: number; from: Point; view: View } | null>(null)
  const penUsed = useRef(false)
  /** 지금 닿아 있는 펜 */
  const penDown = useRef<number | null>(null)
  const pointOf = (e: { clientX: number; clientY: number }): Point => {
    const r = areaRef.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const middle = ([a, b = a]: Point[]): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
  const gapOf = ([a, b = a]: Point[]) => Math.hypot(a.x - b.x, a.y - b.y)

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button) return
    if (performance.now() - openedAt.current < SETTLE) return
    if (penDown.current !== null && e.pointerType === 'touch') return
    endKeyStroke()
    e.currentTarget.focus({ preventScroll: true })
    e.currentTarget.setPointerCapture?.(e.pointerId)
    const p = pointOf(e)
    if (e.pointerType === 'pen') {
      // 먼저 닿아 있던 손바닥은 없는 것으로 친다
      penUsed.current = true
      penDown.current = e.pointerId
      cancelStroke()
      down.current.clear()
      grab.current = null
    }
    down.current.set(e.pointerId, p)
    const points = [...down.current.values()]
    if (points.length === 2) {
      cancelStroke()
      grab.current = { gap: gapOf(points), from: middle(points), view }
      return
    }
    if (points.length > 2 || grab.current) return
    if (tool === 'move' || (penUsed.current && e.pointerType === 'touch')) {
      grab.current = { gap: 0, from: p, view }
      return
    }
    const erase = tool === 'erase' || (e.pointerType === 'pen' && (e.buttons & PEN_ERASER) !== 0)
    const q = toImage(p)
    hold.begin()
    stroke.current = { id: e.pointerId, last: q, erase, radius }
    setCursor(p)
    line(q, q, radius, erase)
  }
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = pointOf(e)
    if (down.current.has(e.pointerId)) down.current.set(e.pointerId, p)
    const g = grab.current
    if (g) {
      const points = [...down.current.values()].slice(0, 2)
      if (!points.length) return
      const zoom = g.gap && points.length > 1 ? (g.view.zoom * gapOf(points)) / g.gap : g.view.zoom
      setView(zoomView(plate, box, g.view, zoom, g.from, middle(points)))
      return
    }
    const st = stroke.current
    if (st ? st.id !== e.pointerId : e.pointerType === 'touch') return
    setCursor(p)
    if (!st) return
    // 빠르게 그으면 한 번에 여러 점이 온다
    const moves = e.nativeEvent.getCoalescedEvents?.() ?? []
    for (const m of moves.length ? moves : [e.nativeEvent]) {
      const q = toImage(pointOf(m))
      line(st.last, q, st.radius, st.erase)
      st.last = q
    }
  }
  const lift = (e: ReactPointerEvent<HTMLDivElement>) => {
    down.current.delete(e.pointerId)
    if (penDown.current === e.pointerId) penDown.current = null
    const rest = [...down.current.values()].slice(0, 2)
    if (!rest.length) grab.current = null
    else if (grab.current) grab.current = { gap: gapOf(rest), from: middle(rest), view }
  }
  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (stroke.current?.id === e.pointerId) {
      stroke.current = null
      hold.end()
      if (e.pointerType === 'touch') setCursor(null)
    }
    lift(e)
  }
  const onPointerCancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (stroke.current?.id === e.pointerId) cancelStroke()
    lift(e)
  }

  const onWheel = (e: WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault()
      setView(zoomView(plate, box, view, view.zoom * Math.exp(-e.deltaY * 0.003), pointOf(e)))
    } else if (zoomed) {
      e.preventDefault()
      const [dx, dy] = e.shiftKey ? [e.deltaX + e.deltaY, 0] : [e.deltaX, e.deltaY]
      setView(clampView(plate, box, { ...view, x: view.x - dx, y: view.y - dy }))
    }
  }

  /** 아직 칠하지 않았으면 얼굴이 많은 위쪽 1/3을 보여 준다 */
  const toggleZoom = () =>
    setView(zoomed ? FIT : focusView(plate, box, lastAt.current ?? { x: image.width / 2, y: image.height / 3 }))

  // ── 키보드 ──
  // 한글 입력 상태에서도 통하도록 글자가 아니라 자판의 자리(code)로 본다.
  // Z는 자판마다 자리가 달라, 로마자가 들어오면 글자로 본다
  const isZ = (e: KeyboardEvent) => (/^[a-z]$/i.test(e.key) ? e.key.toLowerCase() === 'z' : e.code === 'KeyZ')
  const onKey = (e: KeyboardEvent) => {
    const ctrl = e.ctrlKey || e.metaKey
    if (ctrl && !e.altKey && !e.shiftKey && isZ(e)) {
      e.preventDefault()
      keyStroke.current = false
      if (stroke.current) cancelStroke()
      else hold.undo()
      return
    }
    if (ctrl || e.altKey) return
    if (e.key === 'Escape') {
      e.preventDefault()
      if (!e.repeat) onClose()
    } else if (e.code === 'Space') {
      if (ownsSpace(e.target)) return
      e.preventDefault()
      if (!e.repeat) onTogglePlay()
    } else if (e.repeat || stroke.current) return
    else if (e.code === 'KeyX') setTool(tool === 'erase' ? 'paint' : 'erase')
    else if (e.code === 'BracketLeft') setSize(SIZES[Math.max(0, SIZES.indexOf(size) - 1)])
    else if (e.code === 'BracketRight') setSize(SIZES[Math.min(SIZES.length - 1, SIZES.indexOf(size) + 1)])
  }
  const onAreaKey = (e: ReactKeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || stroke.current) return
    const from = cursor ?? { x: box.w / 2, y: box.h / 2 }
    const erase = tool === 'erase'
    const arrow = ARROWS[e.key]
    if (arrow) {
      e.preventDefault()
      const [dx, dy] = arrow
      if (tool === 'move') {
        setView(clampView(plate, box, { ...view, x: view.x - dx * PAN, y: view.y - dy * PAN }))
        return
      }
      const between = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))
      const want = { x: from.x + (dx * size) / 2, y: from.y + (dy * size) / 2 }
      // 화면 끝을 넘어가면 그만큼 그림을 옮긴다
      const next = clampView(plate, box, {
        ...view,
        x: view.x - (want.x - between(want.x, 0, box.w)),
        y: view.y - (want.y - between(want.y, 0, box.h)),
      })
      const moved = placePlate(plate, box, next)
      // 화면에 보이는 그림 안에서만 옮긴다
      const to = {
        x: between(want.x + next.x - view.x, Math.max(moved.left, 0), Math.min(moved.left + moved.w, box.w)),
        y: between(want.y + next.y - view.y, Math.max(moved.top, 0), Math.min(moved.top + moved.h, box.h)),
      }
      setView(next)
      setCursor(to)
      if (!e.shiftKey) return
      if (!keyStroke.current) hold.begin()
      keyStroke.current = true
      // 그림을 옮기기 전의 좌표로 긋는다
      line(toImage(from), toImage({ x: to.x - (next.x - view.x), y: to.y - (next.y - view.y) }), radius, erase)
    } else if (e.key === 'Enter' && !e.repeat) {
      e.preventDefault()
      endKeyStroke()
      setCursor(from)
      if (tool === 'move') return
      hold.begin()
      line(toImage(from), toImage(from), radius, erase)
      hold.end()
    }
  }

  const onKeyUp = (e: KeyboardEvent) => {
    if (e.key === 'Shift' || e.key in ARROWS) endKeyStroke()
  }

  const listeners = useRef({ onKey, onKeyUp, onWheel })
  listeners.current = { onKey, onKeyUp, onWheel }
  useEffect(() => {
    const el = areaRef.current!
    const key = (e: KeyboardEvent) => listeners.current.onKey(e)
    const keyUp = (e: KeyboardEvent) => listeners.current.onKeyUp(e)
    const wheel = (e: WheelEvent) => listeners.current.onWheel(e)
    // 획이 끝나자마자 버튼을 누르면 브라우저가 밀기의 끝으로 보고 삼킨다. 그림 위의 손가락은 여기서만 쓴다
    const own = (e: TouchEvent) => e.preventDefault()
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', keyUp)
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('touchstart', own, { passive: false })
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', keyUp)
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('touchstart', own)
    }
  }, [])

  const plain = 'side:px-1.5'
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="hold-title"
      className="fixed inset-0 z-30 grid grid-rows-[auto_minmax(min(12rem,45vh),1fr)_auto] overflow-y-auto overscroll-none bg-bg side:grid-cols-[minmax(0,1fr)_auto] side:grid-rows-[auto_minmax(0,1fr)]"
    >
      {/* 전부 칠하면 같은 자리에서 알려 준다 */}
      <h2
        id="hold-title"
        className="px-4 py-2 text-center text-list text-ink side:col-start-2 side:w-[20rem] side:px-3 side:pb-0 side:text-base"
      >
        {full ? s.full : s.title}
      </h2>
      <p role="status" className="sr-only">
        {full ? s.full : ''}
      </p>

      <div className="min-h-0 min-w-0 side:row-span-2 side:row-start-1">
        <div
          ref={areaRef}
          tabIndex={0}
          role="application"
          aria-label={s.area}
          onKeyDown={onAreaKey}
          onBlur={endKeyStroke}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onPointerLeave={() => !stroke.current && setCursor(null)}
          onContextMenu={(e) => e.preventDefault()}
          className={cx(
            'relative h-full w-full touch-none select-none overflow-hidden !outline-offset-[-3px]',
            tool === 'move' ? 'cursor-grab' : 'cursor-none',
          )}
        >
          <canvas
            ref={artRef}
            className={cx('absolute max-w-none rounded-art', params.background === 'transparent' && 'checker')}
            style={{ left: at.left, top: at.top, width: at.w, height: at.h }}
          />
          <canvas ref={markRef} className="pointer-events-none absolute inset-0 h-full w-full" />
          {cursor && tool !== 'move' && (
            <span
              aria-hidden="true"
              className={cx(
                'pointer-events-none absolute rounded-full border-2 border-ink forced-color-adjust-none shadow-[0_0_0_1.5px_rgb(var(--deep)),inset_0_0_0_1.5px_rgb(var(--deep))]',
                tool === 'erase' && 'border-dashed',
              )}
              style={{ width: size, height: size, left: cursor.x - size / 2, top: cursor.y - size / 2 }}
            />
          )}
        </div>
      </div>

      {/* 마우스로 누른 버튼이 포커스를 가져가지 않게 한다. Space와 화살표가 계속 그림에서 통한다 */}
      <div
        onMouseDown={(e) => e.preventDefault()}
        // 키보드로 누른 것은 detail이 0이다
        onClickCapture={(e) => {
          if (e.detail && performance.now() - openedAt.current < SETTLE) e.stopPropagation()
        }}
        className="flex flex-wrap items-center justify-center gap-x-8 gap-y-2 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 side:col-start-2 side:w-[20rem] side:content-center side:gap-y-1 side:px-3 side:pt-0"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 phone:w-full phone:gap-x-2.5 side:w-full side:gap-y-1">
          <div role="group" aria-label={s.tool} className="flex flex-auto gap-1.5">
            <Pick on={tool === 'paint'} onClick={() => setTool('paint')} title="X">
              {s.paint}
            </Pick>
            <Pick on={tool === 'erase'} onClick={() => setTool('erase')} title="X">
              {s.erase}
            </Pick>
          </div>
          <div role="group" aria-label={s.size} className="flex gap-1.5 side:flex-auto">
            {SIZES.map((px, i) => (
              <Pick key={px} on={size === px} onClick={() => setSize(px)} aria-label={s.sizes[i]} title="[ ]">
                <span className="block rounded-full bg-current forced-color-adjust-none forced-colors:bg-[ButtonText]" style={{ width: DOTS[i], height: DOTS[i] }} />
              </Pick>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center phone:w-full phone:justify-between side:w-full side:justify-between">
          <Button look="plain" className={plain} onClick={() => hold.undo()} blocked={!hold.canUndo} title="Ctrl+Z">
            {s.undo}
          </Button>
          <Button look="plain" className={plain} onClick={() => hold.invert()}>
            {s.invert}
          </Button>
          <Button look="plain" className={plain} onClick={onTogglePlay} title="Space">
            {playing ? t.stage.pause : t.stage.play}
          </Button>
          <Button look="plain" className={plain} onClick={toggleZoom}>
            {zoomed ? t.stage.zoomOut : t.stage.zoomIn}
          </Button>
          {zoomed && (
            <Button
              look="plain"
              aria-pressed={tool === 'move'}
              onClick={() => setTool(tool === 'move' ? 'paint' : 'move')}
              className={cx(plain, 'aria-pressed:font-semibold aria-pressed:underline aria-pressed:underline-offset-4')}
            >
              {s.move}
            </Button>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Esc"
          className="min-h-14 cursor-pointer rounded border border-transparent bg-primary px-8 text-cta font-semibold text-deep hover:bg-primary-hover narrow:w-full narrow:max-w-md side:min-h-11"
        >
          {s.done}
        </button>
      </div>
    </div>
  )
}
