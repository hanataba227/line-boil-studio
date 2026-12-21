import type { CSSProperties } from 'react'

/** 투명 배경을 보여 주는 체커 무늬 */
export const CHECKER_STYLE: CSSProperties = {
  backgroundColor: 'rgb(var(--surface))',
  backgroundImage:
    'linear-gradient(45deg,rgb(var(--line)) 25%,transparent 25%),linear-gradient(-45deg,rgb(var(--line)) 25%,transparent 25%),linear-gradient(45deg,transparent 75%,rgb(var(--line)) 75%),linear-gradient(-45deg,transparent 75%,rgb(var(--line)) 75%)',
  backgroundSize: '16px 16px',
  backgroundPosition: '0 0,0 8px,8px -8px,-8px 0',
}
