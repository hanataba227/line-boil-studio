/**
 * 그림 넣기 — 파일 선택, 화면 어디에나 끌어다 놓기, 붙여넣기
 *
 * 여는 동안 다른 그림이 들어오면 마지막 그림만 쓴다. 열지 못하면 지금 상태를 그대로 두고 이유만 알린다.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import type { ImageFile } from '../types'
import { fileToImageFile, type ImageFileMessages } from '../utils/image-file'
import { isTyping } from '../utils/focus'

interface Options {
  messages: ImageFileMessages
  /** 일괄 처리 창이 열려 있으면 그 창이 파일을 받는다 */
  disabled: boolean
  /** 칠하는 창이 열려 있으면 넣지 않는다. 놓은 파일을 브라우저가 열어 페이지를 떠나지도 않게 한다 */
  blocked: boolean
  onImage: (image: ImageFile) => void
  onError: (message: string) => void
}

export function useImageInput(options: Options) {
  const [opening, setOpening] = useState(false)
  const [dragging, setDragging] = useState(false)
  const latest = useRef(options)
  latest.current = options
  const job = useRef(0)

  const take = useCallback(async (file: File | null | undefined) => {
    if (!file) return
    const id = ++job.current
    setOpening(true)
    try {
      const image = await fileToImageFile(file, latest.current.messages)
      if (id === job.current) latest.current.onImage(image)
    } catch (err) {
      if (id === job.current) latest.current.onError(err instanceof Error ? err.message : latest.current.messages.loadFailed)
    } finally {
      if (id === job.current) setOpening(false)
    }
  }, [])

  useEffect(() => {
    // 안쪽 부품으로 옮겨 갈 때마다 enter·leave가 쌍으로 오므로 개수를 센다
    let depth = 0
    const reset = () => {
      depth = 0
      setDragging(false)
    }
    /** 글자나 링크를 끌 때는 건드리지 않는다 */
    const hasFiles = (e: DragEvent) => !latest.current.disabled && !!e.dataTransfer?.types.includes('Files')
    const refuse = (e: DragEvent) => {
      if (!latest.current.blocked) return false
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'none'
      return true
    }
    const onEnter = (e: DragEvent) => {
      if (refuse(e)) return
      if (!hasFiles(e)) return
      e.preventDefault()
      depth++
      setDragging(true)
    }
    const onOver = (e: DragEvent) => {
      if (refuse(e)) return
      if (hasFiles(e)) e.preventDefault()
    }
    const onLeave = (e: DragEvent) => {
      if (hasFiles(e) && --depth <= 0) reset()
    }
    const onDrop = (e: DragEvent) => {
      if (refuse(e)) return
      const mine = hasFiles(e)
      reset()
      if (!mine) return
      e.preventDefault()
      take(e.dataTransfer?.files[0])
    }
    const onPaste = (e: ClipboardEvent) => {
      if (latest.current.disabled || latest.current.blocked || isTyping(e.target)) return
      const file = Array.from(e.clipboardData?.items ?? [])
        .find((i) => i.kind === 'file' && i.type.startsWith('image/'))
        ?.getAsFile()
      if (!file) return
      e.preventDefault()
      take(file)
    }
    window.addEventListener('dragenter', onEnter)
    window.addEventListener('dragover', onOver)
    window.addEventListener('dragleave', onLeave)
    window.addEventListener('drop', onDrop)
    window.addEventListener('paste', onPaste)
    return () => {
      window.removeEventListener('dragenter', onEnter)
      window.removeEventListener('dragover', onOver)
      window.removeEventListener('dragleave', onLeave)
      window.removeEventListener('drop', onDrop)
      window.removeEventListener('paste', onPaste)
    }
  }, [take])

  return { opening, dragging, take }
}
