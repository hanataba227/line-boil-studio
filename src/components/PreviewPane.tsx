import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import type { GIFResult, ImageFile, ProcessingParams } from '../types'
import { useLivePreview } from '../hooks/useLivePreview'
import { formatBytes } from '../utils/format'
import { useT } from '../i18n'
import { PREVIEW_MAX_PX } from '../constants/presets'
import { canvasLayout } from '../engine/canvas'
import { originalStyle } from './original-style'
import { CHECKER_STYLE } from './checker'

/** 확대 미리보기 최대 해상도 (긴 변) */
const ZOOM_MAX_PX = 2048

interface Props {
  imageFile: ImageFile | null
  params: ProcessingParams
  seed: number
  gifResult: GIFResult | null
  isProcessing: boolean
  progress: number | null
  /** 미리보기 재생 중 여부 (Space로 전환) */
  playing?: boolean
  onTogglePlay?: () => void
  /** 변형 보기 (V1): 켜면 단일 미리보기 대신 content를 보여 준다 */
  variations?: { open: boolean; onToggle: (open: boolean) => void; content: ReactNode }
}

export default function PreviewPane({
  imageFile,
  params,
  seed,
  gifResult,
  isProcessing,
  progress,
  playing = true,
  onTogglePlay,
  variations,
}: Props) {
  const t = useT()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  // B4: 확대 — 같은 패턴을 원본에 가까운 해상도로 렌더하고 드래그로 이동
  const [zoomed, setZoomed] = useState(false)
  const preview = useLivePreview(canvasRef, imageFile, params, seed, playing, zoomed ? ZOOM_MAX_PX : PREVIEW_MAX_PX)
  // C6: 누르고 있는 동안 원본 표시
  const [comparing, setComparing] = useState(false)
  // 캔버스 비율을 골랐으면 원본을 캔버스 안 그림 자리에 겹쳐 보여 준다
  const [compareRect, setCompareRect] = useState<{ left: number; top: number; width: number; height: number } | null>(null)
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null)

  const varOpen = !!variations?.open && !!imageFile
  const showResult = !!gifResult && !isProcessing && !varOpen
  const transparentBg = params.background === 'transparent'
  const zoomView = zoomed && !showResult && !!imageFile

  useEffect(() => {
    if (!imageFile) setZoomed(false)
  }, [imageFile])

  // 확대 직후(캔버스가 커지면) 가운데부터 보이게 — 사용자가 끌어서 옮긴 뒤에는 그대로
  const panned = useRef(false)
  useEffect(() => {
    const box = boxRef.current
    const canvas = canvasRef.current
    if (!zoomView || !box || !canvas) return
    panned.current = false
    const center = () => {
      if (panned.current) return
      box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2
      box.scrollTop = (box.scrollHeight - box.clientHeight) / 2
    }
    center()
    const ro = new ResizeObserver(center)
    ro.observe(canvas)
    return () => ro.disconnect()
  }, [zoomView])

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!imageFile) return
    if (zoomView) {
      const box = e.currentTarget
      drag.current = { x: e.clientX, y: e.clientY, left: box.scrollLeft, top: box.scrollTop }
      box.setPointerCapture?.(e.pointerId)
    } else {
      const c = canvasRef.current
      const align = !!c && c.offsetWidth > 0 && params.canvasRatio !== 'original'
      setCompareRect(align ? { left: c.offsetLeft, top: c.offsetTop, width: c.offsetWidth, height: c.offsetHeight } : null)
      setComparing(true)
    }
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    panned.current = true
    e.currentTarget.scrollLeft = d.left - (e.clientX - d.x)
    e.currentTarget.scrollTop = d.top - (e.clientY - d.y)
  }
  const stopPointer = () => {
    setComparing(false)
    drag.current = null
  }

  return (
    <section aria-label={t.preview.region} className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-sm font-semibold text-ink-secondary">
          {showResult ? t.preview.result : t.preview.live}
        </h2>
        <div className="flex items-center gap-2 min-w-0">
          {!showResult && imageFile && (
            <span className="text-micro text-ink-subtle truncate" aria-live="polite">
              {varOpen ? t.variations.hint : preview.isRendering ? t.preview.updating : zoomView ? '' : t.preview.liveHint}
            </span>
          )}
          {variations && imageFile && (
            <div className="flex shrink-0 rounded-md border border-line overflow-hidden" role="group" aria-label={t.variations.viewGroup}>
              {[
                { open: false, label: t.variations.single, title: undefined },
                { open: true, label: t.variations.open, title: t.variations.openTitle },
              ].map((o) => (
                <button
                  key={o.label}
                  type="button"
                  aria-pressed={varOpen === o.open}
                  title={o.title}
                  onClick={() => variations.onToggle(o.open)}
                  className={[
                    'px-2 py-0.5 text-caption transition-colors duration-200 cursor-pointer',
                    varOpen === o.open ? 'bg-brand text-white' : 'text-ink-secondary hover:bg-surface-hover',
                  ].join(' ')}
                >
                  {o.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {varOpen && variations.content}

      <div
        ref={boxRef}
        className={[
          'relative rounded-xl border border-line flex-1 min-h-48',
          varOpen ? 'hidden' : '',
          zoomView
            ? 'overflow-auto h-72 max-h-72 cursor-grab active:cursor-grabbing touch-none select-none'
            : 'overflow-hidden flex items-center justify-center',
          transparentBg ? '' : 'bg-surface-muted',
        ].join(' ')}
        style={transparentBg ? CHECKER_STYLE : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={stopPointer}
        onPointerLeave={zoomView ? undefined : stopPointer}
        onPointerCancel={stopPointer}
        onContextMenu={(e) => e.preventDefault()}
        title={imageFile ? (zoomView ? t.preview.zoomTitle : t.preview.holdTitle) : undefined}
      >
        {comparing && imageFile && compareRect && (
          <div
            className="absolute z-10 overflow-hidden"
            style={{ ...compareRect, ...(transparentBg ? CHECKER_STYLE : { background: 'rgb(var(--surface-muted))' }) }}
          >
            <img
              src={imageFile.dataUrl}
              alt={t.preview.compareAlt}
              className="absolute max-w-none"
              style={originalStyle(canvasLayout(imageFile.width, imageFile.height, params), imageFile)}
              draggable={false}
            />
          </div>
        )}
        {comparing && imageFile && !compareRect && (
          <img
            src={imageFile.dataUrl}
            alt={t.preview.compareAlt}
            className="absolute inset-0 m-auto max-w-full max-h-72 object-contain z-10"
            style={transparentBg ? CHECKER_STYLE : { background: 'rgb(var(--surface-muted))' }}
            draggable={false}
          />
        )}
        {comparing && (
          <span className="absolute top-2 left-2 z-20 text-micro font-semibold bg-surface-inverse/80 text-white px-2 py-0.5 rounded">
            {t.common.original}
          </span>
        )}
        {showResult &&
          (gifResult.format === 'MP4' ? (
            <video
              src={gifResult.objectUrl}
              aria-label={t.preview.resultAlt}
              className="max-w-full max-h-72 object-contain"
              autoPlay
              loop
              muted
              playsInline
            />
          ) : (
            <img
              src={gifResult.previewUrl ?? gifResult.objectUrl}
              alt={t.preview.resultAlt}
              className="max-w-full max-h-72 object-contain"
            />
          ))}

        <canvas
          ref={canvasRef}
          aria-label={t.preview.canvasLabel}
          className={[
            zoomView ? 'block max-w-none m-auto' : 'max-w-full max-h-72 object-contain',
            showResult || !imageFile ? 'hidden' : '',
            preview.isRendering ? 'opacity-70' : '',
          ].join(' ')}
        />

        {!imageFile && (
          <div className="flex flex-col items-center gap-2 p-6 text-center">
            <p className="text-sm text-ink-subtle">{t.preview.empty}</p>
          </div>
        )}

        {isProcessing && (
          <div className="absolute inset-0 bg-surface/70 flex flex-col items-center justify-center gap-2">
            <div
              className="w-8 h-8 border-2 border-brand border-t-transparent rounded-full animate-spin"
              aria-label={t.preview.generating}
            />
            <p className="text-sm text-ink-secondary">
              {t.preview.generatingFmt(t.output.formatLabel(params.outputFormat))} {progress !== null ? `${Math.round(progress * 100)}%` : ''}
            </p>
          </div>
        )}

        {preview.error && !showResult && (
          <p role="alert" className="absolute bottom-2 inset-x-2 text-xs text-danger text-center">
            {t.preview.error}: {preview.error}
          </p>
        )}
      </div>

      <div className={['flex items-center justify-between mt-1 min-h-5', varOpen ? 'hidden' : ''].join(' ')}>
        {imageFile && !showResult ? (
          <div className="flex items-center gap-3">
            {onTogglePlay && (
              <button
                type="button"
                onClick={onTogglePlay}
                className="text-caption text-ink-muted hover:text-brand cursor-pointer"
              >
                {playing ? t.preview.pause : t.preview.play}
              </button>
            )}
            <button
              type="button"
              onClick={() => setZoomed((z) => !z)}
              aria-pressed={zoomed}
              title={t.preview.zoomTitle}
              className="text-caption text-ink-muted hover:text-brand cursor-pointer"
            >
              {zoomed ? t.preview.zoomOut : t.preview.zoomIn}
            </button>
            {preview.gpu && (
              <span className="text-micro font-semibold text-ink-faint" title="WebGL2">
                {t.preview.gpu}
              </span>
            )}
          </div>
        ) : (
          <span />
        )}
        {showResult ? (
          <p className="text-micro text-ink-subtle">
            {gifResult.width} × {gifResult.height} px · {t.output.formatLabel(gifResult.format)} · {formatBytes(gifResult.blob.size)}
          </p>
        ) : (
          imageFile && <p className="text-micro text-ink-subtle">{zoomView ? t.preview.zoomHint : t.preview.hint}</p>
        )}
      </div>
    </section>
  )
}
