import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cx } from '../../utils/cx'

const STYLES = {
  /** 그림 아래 줄 */
  plain: 'px-3 text-ui hover:text-ink aria-pressed:text-ink phone:px-1.5 phone:text-sm',
  /** 문장 옆에 놓는 버튼 */
  link: 'text-sm underline decoration-line-strong underline-offset-4 hover:text-ink',
  outline: 'rounded border border-line-strong px-4 text-ui text-ink hover:bg-surface',
  // 투명한 테두리는 고대비 모드에서 보인다
  primary: 'rounded border border-transparent bg-primary px-4 text-ui font-semibold text-deep hover:bg-primary-hover',
} as const

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  look: keyof typeof STYLES
  /** 지금은 쓸 수 없음. disabled와 달리 포커스를 잃지 않는다 */
  blocked?: boolean
}

export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { look, blocked = false, className, onClick, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      aria-disabled={blocked || undefined}
      onClick={blocked ? undefined : onClick}
      className={cx(
        'min-h-11 min-w-11',
        STYLES[look],
        blocked ? 'cursor-not-allowed opacity-70' : 'cursor-pointer',
        className,
      )}
      {...rest}
    />
  )
})
