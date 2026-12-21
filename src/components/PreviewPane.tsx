import { useRef, useState, type CSSProperties } from 'react'
import type { GIFResult, ImageFile, ProcessingParams } from '../types'
import { useLivePreview } from '../hooks/useLivePreview'
import { formatBytes } from '../utils/format'
import { useT } from '../i18n'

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
}

const CHECKER_STYLE: CSSProperties = {
  backgroundColor: '#fff',
  backgroundImage:
    'linear-gradient(45deg,#e5e7eb 25%,transparent 25%),linear-gradient(-45deg,#e5e7eb 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#e5e7eb 75%),linear-gradient(-45deg,transparent 75%,#e5e7eb 75%)',
  backgroundSize: '16px 16px',
  backgroundPosition: '0 0,0 8px,8px -8px,-8px 0',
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
}: Props) {
  const t = useT()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const preview = useLivePreview(canvasRef, imageFile, params, seed, playing)
  // C6: 누르고 있는 동안 원본 표시
  const [comparing, setComparing] = useState(false)
  const stopCompare = () => setComparing(false)

  const showResult = !!gifResult && !isProcessing
  const transparentBg = params.background === 'transparent'

  return (
    <section aria-label={t.preview.region} className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-sm font-semibold text-gray-700">
          {showResult ? t.preview.result : t.preview.live}
        </h2>
        {!showResult && imageFile && (
          <span className="text-[10px] text-gray-400" aria-live="polite">
            {preview.isRendering ? t.preview.updating : t.preview.liveHint}
          </span>
        )}
      </div>

      <div
        className={[
          'relative rounded-xl border border-gray-200 overflow-hidden flex items-center justify-center flex-1 min-h-48',
          transparentBg ? '' : 'bg-[#F5F5F5]',
        ].join(' ')}
        style={transparentBg ? CHECKER_STYLE : undefined}
        onPointerDown={() => imageFile && setComparing(true)}
        onPointerUp={stopCompare}
        onPointerLeave={stopCompare}
        onPointerCancel={stopCompare}
        onContextMenu={(e) => e.preventDefault()}
        title={imageFile ? t.preview.holdTitle : undefined}
      >
        {comparing && imageFile && (
          <img
            src={imageFile.dataUrl}
            alt={t.preview.compareAlt}
            className="absolute inset-0 m-auto max-w-full max-h-72 object-contain z-10"
            style={transparentBg ? CHECKER_STYLE : { background: '#F5F5F5' }}
            draggable={false}
          />
        )}
        {comparing && (
          <span className="absolute top-2 left-2 z-20 text-[10px] font-semibold bg-gray-900/80 text-white px-2 py-0.5 rounded">
            {t.common.original}
          </span>
        )}
        {showResult && (
          <img
            src={gifResult.objectUrl}
            alt={t.preview.resultAlt}
            className="max-w-full max-h-72 object-contain"
          />
        )}

        <canvas
          ref={canvasRef}
          aria-label={t.preview.canvasLabel}
          className={[
            'max-w-full max-h-72 object-contain',
            showResult || !imageFile ? 'hidden' : '',
            preview.isRendering ? 'opacity-70' : '',
          ].join(' ')}
        />

        {!imageFile && (
          <div className="flex flex-col items-center gap-2 p-6 text-center">
            <p className="text-sm text-gray-400">{t.preview.empty}</p>
          </div>
        )}

        {isProcessing && (
          <div className="absolute inset-0 bg-white/70 flex flex-col items-center justify-center gap-2">
            <div
              className="w-8 h-8 border-2 border-[#6C63FF] border-t-transparent rounded-full animate-spin"
              aria-label={t.preview.generating}
            />
            <p className="text-sm text-gray-600">
              {t.preview.generatingFmt(params.outputFormat)} {progress !== null ? `${Math.round(progress * 100)}%` : ''}
            </p>
          </div>
        )}

        {preview.error && !showResult && (
          <p role="alert" className="absolute bottom-2 inset-x-2 text-xs text-red-600 text-center">
            {t.preview.error}: {preview.error}
          </p>
        )}
      </div>

      <div className="flex items-center justify-between mt-1 min-h-5">
        {imageFile && !showResult && onTogglePlay ? (
          <button
            type="button"
            onClick={onTogglePlay}
            className="text-[11px] text-gray-500 hover:text-[#6C63FF] cursor-pointer"
          >
            {playing ? t.preview.pause : t.preview.play}
          </button>
        ) : (
          <span />
        )}
        {showResult ? (
          <p className="text-[10px] text-gray-400">
            {gifResult.width} × {gifResult.height} px · {gifResult.format} · {formatBytes(gifResult.blob.size)}
          </p>
        ) : (
          imageFile && <p className="text-[10px] text-gray-400">{t.preview.hint}</p>
        )}
      </div>
    </section>
  )
}
