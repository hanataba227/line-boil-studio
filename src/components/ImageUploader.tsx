import { useCallback, useEffect, useRef, useState, DragEvent, ChangeEvent } from 'react'
import { ImageFile } from '../types'
import { useT } from '../i18n'
import { fileToImageFile } from '../utils/image-file'

interface Props {
  onUpload: (imageFile: ImageFile) => void
  imageFile: ImageFile | null
  /** 다른 창(일괄 처리 패널)이 열려 있으면 붙여넣기를 받지 않는다 */
  pasteDisabled?: boolean
}

export default function ImageUploader({ onUpload, imageFile, pasteDisabled = false }: Props) {
  const t = useT()
  const [isDragging, setIsDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const processFile = useCallback(
    async (file: File) => {
      setError(null)
      setIsLoading(true)

      try {
        onUpload(await fileToImageFile(file, t.uploader))
      } catch (err) {
        setError(err instanceof Error ? err.message : t.uploader.processFailed)
      } finally {
        setIsLoading(false)
      }
    },
    [onUpload, t],
  )

  // 클립보드 붙여넣기 (Ctrl+V / Cmd+V)
  useEffect(() => {
    if (pasteDisabled) return
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      const item = Array.from(e.clipboardData?.items ?? []).find((i) => i.type.startsWith('image/'))
      const file = item?.getAsFile()
      if (file) {
        e.preventDefault()
        processFile(file)
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [processFile, pasteDisabled])

  const handleDragOver = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault()
      setIsDragging(false)
      const file = e.dataTransfer.files[0]
      if (file) processFile(file)
    },
    [processFile],
  )

  const handleFileChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (file) processFile(file)
      e.target.value = ''
    },
    [processFile],
  )

  const handleClick = useCallback(() => {
    inputRef.current?.click()
  }, [])

  return (
    <section aria-label={t.uploader.region} className="flex flex-col h-full">
      <h2 className="text-sm font-semibold text-ink-secondary mb-2">{t.uploader.title}</h2>

      <div
        role="button"
        tabIndex={0}
        aria-label={t.uploader.dropzone}
        className={[
          'border-2 border-dashed rounded-xl text-center transition-colors duration-200 cursor-pointer flex flex-col items-center justify-center flex-1 min-h-48',
          isDragging
            ? 'border-brand bg-brand-subtle'
            : imageFile
              ? 'border-line hover:border-brand bg-surface-muted'
              : 'border-line-strong hover:border-brand hover:bg-surface-sunken',
        ].join(' ')}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={handleClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') handleClick()
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/jpg,image/webp"
          onChange={handleFileChange}
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
        />

        {isLoading ? (
          <div className="flex flex-col items-center gap-2 p-6">
            <div
              className="w-8 h-8 border-2 border-brand border-t-transparent rounded-full animate-spin"
              aria-label={t.uploader.loading}
            />
            <p className="text-sm text-ink-muted">{t.uploader.processing}</p>
          </div>
        ) : imageFile ? (
          <div className="flex flex-col items-center gap-3 p-4 w-full">
            <img
              src={imageFile.dataUrl}
              alt={t.uploader.uploadedAlt}
              className="max-w-full max-h-56 object-contain rounded-lg"
            />
            <div className="text-xs text-ink-muted space-y-0.5 text-center">
              <p className="font-medium text-ink-secondary truncate max-w-full">{imageFile.name}</p>
              <p>
                {imageFile.width} × {imageFile.height} px · {imageFile.format}
                {imageFile.dpi !== null ? ` · ${imageFile.dpi} DPI` : ''}
              </p>
              <p className="text-micro text-ink-subtle">{t.uploader.clickToChange}</p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 p-6">
            <svg
              width="40"
              height="40"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              className={isDragging ? 'text-brand' : 'text-ink-subtle'}
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
            <p className="text-sm font-medium text-ink-secondary">
              {isDragging ? t.uploader.dropHere : t.uploader.dragOrClick}
            </p>
            <p className="text-xs text-ink-subtle">{t.uploader.formats}</p>
          </div>
        )}
      </div>

      {/* Error */}
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  )
}
