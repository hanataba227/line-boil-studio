import { useEffect, useRef, useState } from 'react'
import type { ImageFile, PresetParams } from '../types'
import { needsLineMap } from '../constants/presets'
import type { LineMap } from '../engine/linemap'
import { lineMapFor } from '../engine/lines'

const DEBOUNCE_MS = 40

export interface ReadyLines {
  image: ImageFile
  map: LineMap
}

/**
 * 지금 설정에 필요한 선 지도. 새 지도가 준비될 때까지 전의 것을 돌려주므로
 * 쓰는 쪽에서 어느 그림의 지도인지 확인해야 한다.
 */
export function useLineMap(
  image: ImageFile,
  params: Pick<PresetParams, 'lineOnly' | 'lineVer' | 'lineSensitivity'>,
): { lines: ReadyLines | null; error: string | null } {
  const [lines, setLines] = useState<ReadyLines | null>(null)
  const [error, setError] = useState<string | null>(null)
  const needed = needsLineMap(params)
  const { lineSensitivity } = params
  const last = useRef<ImageFile | null>(null)
  useEffect(() => {
    if (!needed) {
      setError(null)
      return
    }
    let stopped = false
    // 민감도를 끄는 동안에는 멈춘 값만 만든다
    const timer = setTimeout(
      () => {
        last.current = image
        lineMapFor(image, lineSensitivity).then(
          (map) => {
            if (stopped) return
            setError(null)
            setLines({ image, map })
          },
          (err: unknown) => {
            if (!stopped) setError(err instanceof Error ? err.message : String(err))
          },
        )
      },
      last.current === image ? DEBOUNCE_MS : 0,
    )
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [needed, image, lineSensitivity])
  return { lines, error }
}
