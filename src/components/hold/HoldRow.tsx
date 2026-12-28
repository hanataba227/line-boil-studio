import type { MouseEvent, RefObject } from 'react'
import { useHoldVersion } from '../../hooks/useHoldVersion'
import type { HoldMask } from '../../state/hold-mask'
import { useT } from '../../i18n'
import { Button } from '../ui/Button'

interface Props {
  hold: HoldMask
  /** 창을 닫으면 돌아올 버튼 */
  openerRef: RefObject<HTMLButtonElement>
  /** 만드는 중에는 열 수 없다 */
  busy: boolean
  onOpen: () => void
}

/** 세부 설정의 한 줄: 떨지 않을 곳 */
export function HoldRow({ hold, openerRef, busy, onOpen }: Props) {
  const t = useT().hold
  useHoldVersion(hold)
  const { empty, percent, full } = hold.stats
  /** 지우기와 되돌리기가 같은 자리에 번갈아 나온다. 더블클릭의 두 번째는 받지 않는다 */
  const once = (run: () => void) => (e: MouseEvent) => {
    if (e.detail < 2) run()
  }
  return (
    <div>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3">
        <p className="text-ink">{t.name}</p>
        <div className="flex gap-4">
          {(!empty || hold.cleared) && (
            <Button look="link" onClick={once(() => (hold.cleared ? hold.undo() : hold.clear()))}>
              {hold.cleared ? t.undo : t.clear}
            </Button>
          )}
          <Button
            ref={openerRef}
            look="outline"
            aria-haspopup="dialog"
            aria-label={`${t.name}: ${empty ? t.open : t.edit}`}
            onClick={onOpen}
            // 창의 "다 했어요"에서 Enter를 누르고 있으면 닫히자마자 여기에 닿는다
            onKeyDown={(e) => {
              if (e.repeat && e.key === 'Enter') e.preventDefault()
            }}
            blocked={busy}
          >
            {empty ? t.open : t.edit}
          </Button>
        </div>
      </div>
      <p className="text-sm" role="status">
        {empty ? t.hint : full ? t.full : t.painted(percent)}
      </p>
    </div>
  )
}
