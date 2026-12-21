import { useRef, type CSSProperties } from 'react'
import type { GIFResult, ImageFile, ProcessingParams } from '../types'
import { useLivePreview } from '../hooks/useLivePreview'
import { formatBytes } from '../utils/format'

interface Props {
  imageFile: ImageFile | null
  params: ProcessingParams
  seed: number
  gifResult: GIFResult | null
  isProcessing: boolean
  progress: number | null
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
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const preview = useLivePreview(canvasRef, imageFile, params, params.background, seed, !!imageFile)

  const showResult = !!gifResult && !isProcessing
  const transparentBg = params.background === 'transparent'

  return (
    <section aria-label="미리보기" className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-sm font-semibold text-gray-700">
          {showResult ? '최종 결과' : '실시간 미리보기'}
        </h2>
        {!showResult && imageFile && (
          <span className="text-[10px] text-gray-400" aria-live="polite">
            {preview.isRendering ? '갱신 중…' : '축소 미리보기 · 최종 결과와 같은 모양'}
          </span>
        )}
      </div>

      <div
        className={[
          'relative rounded-xl border border-gray-200 overflow-hidden flex items-center justify-center flex-1 min-h-48',
          transparentBg ? '' : 'bg-[#F5F5F5]',
        ].join(' ')}
        style={transparentBg ? CHECKER_STYLE : undefined}
      >
        {showResult && (
          <img
            src={gifResult.objectUrl}
            alt="Line Boil 효과 결과"
            className="max-w-full max-h-72 object-contain"
          />
        )}

        <canvas
          ref={canvasRef}
          aria-label="Line Boil 실시간 미리보기"
          className={[
            'max-w-full max-h-72 object-contain',
            showResult || !imageFile ? 'hidden' : '',
            preview.isRendering ? 'opacity-70' : '',
          ].join(' ')}
        />

        {!imageFile && (
          <div className="flex flex-col items-center gap-2 p-6 text-center">
            <p className="text-sm text-gray-400">이미지를 올리면 바로 미리보기가 재생돼요</p>
          </div>
        )}

        {isProcessing && (
          <div className="absolute inset-0 bg-white/70 flex flex-col items-center justify-center gap-2">
            <div
              className="w-8 h-8 border-2 border-[#6C63FF] border-t-transparent rounded-full animate-spin"
              aria-label="생성 중"
            />
            <p className="text-sm text-gray-600">
              {params.outputFormat} 생성 중… {progress !== null ? `${Math.round(progress * 100)}%` : ''}
            </p>
          </div>
        )}

        {preview.error && !showResult && (
          <p role="alert" className="absolute bottom-2 inset-x-2 text-xs text-red-600 text-center">
            미리보기 오류: {preview.error}
          </p>
        )}
      </div>

      {showResult && (
        <p className="text-[10px] text-gray-400 text-center mt-1">
          {gifResult.width} × {gifResult.height} px · {gifResult.format} · {formatBytes(gifResult.blob.size)}
        </p>
      )}
    </section>
  )
}
