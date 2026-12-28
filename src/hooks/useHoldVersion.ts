import { useSyncExternalStore } from 'react'
import type { HoldMask } from '../state/hold-mask'

const never = () => () => {}

/** 칠한 것이 바뀌면(획이 끝날 때마다) 다시 그린다. 칠한 것이 없는 그림은 0 */
export function useHoldVersion(hold: HoldMask | null | undefined): number {
  return useSyncExternalStore(hold?.subscribe ?? never, () => hold?.version ?? 0)
}
