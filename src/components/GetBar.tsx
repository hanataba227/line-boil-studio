import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { cx } from '../utils/cx'
import { useT } from '../i18n'
import { Button } from './ui/Button'

interface Props {
  buttonRef: RefObject<HTMLButtonElement>
  /** 사용자의 그림이 있는가 (샘플이면 false) */
  hasImage: boolean
  /** 다른 앱 안에서 열린 화면인가 */
  inApp: boolean
  opening: boolean
  /** 만드는 중이면 0–1 */
  progress: number | null
  /** 화면의 형식 이름 (GIF, MP4 …) */
  format: string
  /** 비교 화면에서 체크한 칸 수 */
  picked: number
  /** 지금 설정으로 만들어 둔 파일이 있는가 */
  ready: boolean
  /** 만들어 둔 파일을 알리는 문장 */
  done: string
  /** 결과 크기 (1080 × 1350) */
  size: string
  /** 받기를 막는 이유 */
  blocked: string | null
  error: string | null
  notice: string | null
  onChoose: () => void
  onGet: () => void
  onCancel: () => void
  onShare: (() => void) | null
  onFormat: () => void
}

/** 금색 버튼 하나와 그 아래 한 줄. 안내·오류·진행 상황은 모두 여기에 나온다 */
export default function GetBar(p: Props) {
  const t = useT()
  const making = p.progress !== null
  const pct = Math.round((p.progress ?? 0) * 100)
  const bar = useRef<HTMLDivElement>(null)

  // 포커스가 있는 부품이 이 영역 뒤에 숨지 않게 실제 높이를 알려 준다
  useEffect(() => {
    const el = bar.current
    if (!el) return
    const root = document.documentElement
    const ro = new ResizeObserver(() => root.style.setProperty('--bar', `${el.offsetHeight}px`))
    ro.observe(el)
    return () => {
      ro.disconnect()
      root.style.removeProperty('--bar')
    }
  }, [])

  // 누른 버튼이 사라지면(취소, 다른 그림 …) 포커스를 금색 버튼으로 옮긴다
  const focused = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    if (!focused.current || focused.current.isConnected) return
    focused.current = null
    if (document.activeElement === document.body) p.buttonRef.current?.focus({ preventScroll: true })
  })

  const label = making
    ? t.get.making
    : p.opening
      ? t.get.opening
      : !p.hasImage
        ? t.get.choose
        : p.ready
          ? t.get.again
          : p.picked > 0
            ? t.compare.get(p.picked)
            : t.get.make(p.format)
  const waiting = making || p.opening
  const stopped = waiting || (!!p.blocked && !p.ready)

  // 우선순위: 오류 > 받기를 막는 이유 > 잠깐 안내 > 기본 문장. 진행 상황은 막대로 따로 보여 준다
  const alert = p.error ?? p.blocked
  const status = alert
    ? ''
    : (p.notice ??
      (making
        ? ''
        : p.ready
          ? p.done
          : p.hasImage
            ? p.size
            : p.inApp
              ? t.get.inApp
              : t.get.privacy))

  return (
    <div
      ref={bar}
      role="group"
      aria-label={t.get.region}
      onFocus={(e) => (focused.current = e.target)}
      className={cx(
        'sticky bottom-0 z-10 mt-2 grid grid-cols-[minmax(0,1fr)] gap-1 bg-bg pb-3 pt-2.5',
        'narrow:order-1 narrow:-mx-5 narrow:mt-0 narrow:border-t narrow:border-line narrow:px-5 narrow:pb-[max(0.5rem,env(safe-area-inset-bottom))]',
        'low:static',
        // 넓은 화면: 버튼과 그 아래 줄이 첫 화면 격자의 2행, 3행에 놓인다 (그림은 버튼 아래쪽까지, 그림 밑의 줄은 3행)
        'roomy:row-span-2 roomy:grid-rows-subgrid',
      )}
    >
      <button
        ref={p.buttonRef}
        type="button"
        aria-disabled={stopped || undefined}
        aria-describedby={p.inApp && !p.hasImage ? 'get-status get-alert' : 'get-alert'}
        onClick={() => {
          if (stopped) return
          if (p.hasImage) p.onGet()
          else p.onChoose()
        }}
        className={cx(
          'min-h-14 rounded border border-transparent px-4 text-cta font-semibold',
          stopped ? 'cursor-default bg-surface text-ink' : 'cursor-pointer bg-primary text-deep hover:bg-primary-hover',
        )}
      >
        {label}
        {making && <span aria-hidden="true"> {pct}%</span>}
      </button>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-1">
        {making && (
          <div
            role="progressbar"
            aria-label={t.get.progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface"
          >
            <div className="h-full bg-ink transition-[width] duration-150" style={{ width: `${pct}%` }} />
          </div>
        )}
        <div className="flex min-h-11 flex-wrap items-center justify-center gap-x-2.5 text-center text-sm">
          {/* 비어 있어도 화면에 둔다 — 나중에 나타난 칸은 읽어 주지 않는 프로그램이 있다 */}
          <div className={cx(!making && p.onShare && 'tiny:w-full')}>
            <p role="status" id="get-status">
              {status}
            </p>
            <p role="alert" id="get-alert" className="text-danger">
              {alert}
            </p>
          </div>
          {making && (
            <Button look="link" onClick={p.onCancel}>
              {t.common.cancel}
            </Button>
          )}
          {!making && p.hasImage && (
            <>
              {p.onShare && (
                <Button look="link" onClick={p.onShare}>
                  {t.get.share}
                </Button>
              )}
              <Button look="link" onClick={p.onFormat}>
                {t.get.formatSize}
              </Button>
              <Button look="link" onClick={p.onChoose} blocked={p.opening}>
                {t.get.other}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
