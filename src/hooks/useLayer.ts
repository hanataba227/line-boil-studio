/**
 * 화면 전체 창과 뒤로 가기
 *
 * 창을 열 때 기록을 하나 만들어, 뒤로 가기가 페이지를 떠나는 대신 창을 닫게 한다.
 * - 화면의 버튼으로 닫으면 그 기록에서 되돌아 나온다. 다음 뒤로 가기는 창을 열기 전과 같다.
 * - 창이 닫힌 뒤 앞으로 가기로 그 기록에 다시 닿으면 곧장 되돌아 나온다.
 * - 창의 기록이 아닌 곳으로 옮겨 가면(주소에 링크를 붙여 넣음) 창을 닫는다.
 */

import { useCallback, useEffect, useRef, useState } from 'react'

/** 지금 기록이 창의 것인가 */
export const onLayer = () => !!(history.state as { layer?: boolean } | null)?.layer

/** @param onBase 창의 기록에서 원래 기록으로 돌아왔을 때 */
export function useLayer(onBase: () => void) {
  const [open, setOpen] = useState(false)
  const latest = useRef({ open, onBase })
  latest.current = { open, onBase }

  const show = useCallback(() => {
    if (!onLayer()) history.pushState({ layer: true }, '')
    setOpen(true)
  }, [])

  const hide = useCallback(() => {
    if (!latest.current.open) return
    latest.current.open = false
    setOpen(false)
    if (onLayer()) history.back()
  }, [])

  const checked = useRef(false)
  useEffect(() => {
    // 창이 열린 채 새로 고쳤다. 창은 닫혀 있으므로 기록에서도 나온다
    if (!checked.current && onLayer()) history.back()
    checked.current = true
    const onPop = () => {
      if (onLayer()) {
        if (!latest.current.open) history.back()
        return
      }
      latest.current.open = false
      setOpen(false)
      latest.current.onBase()
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  return { open, show, hide }
}
