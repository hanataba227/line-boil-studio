import type {
  Background,
  GIFResult,
  ImageFile,
  OutputFormat,
  OutputScale,
  ProcessingParams,
} from '../types'
import { estimateMemory, outputDims } from '../engine/encoder'
import { formatBytes } from '../utils/format'
import { PADDING_LIMITS } from '../constants/presets'

interface Props {
  params: ProcessingParams
  imageFile: ImageFile | null
  gifResult: GIFResult | null
  isProcessing: boolean
  progress: number | null
  onGenerate: () => void
  onCancel: () => void
  onParamsChange: (params: Partial<ProcessingParams>) => void
  onDownload: () => void
  /** 기기 공유 시트(Web Share)로 보내기 — 지원하지 않으면 undefined */
  onShare?: () => void
}

const FORMATS: { value: OutputFormat; label: string; hint: string }[] = [
  { value: 'GIF', label: 'GIF', hint: '어디서나 재생 · 256색' },
  { value: 'APNG', label: 'APNG', hint: '풀컬러 · 부드러운 투명 · 용량 큼' },
]

const SCALES: { value: OutputScale; label: string }[] = [
  { value: 1, label: '원본 (100%)' },
  { value: 0.75, label: '75%' },
  { value: 0.5, label: '50%' },
  { value: 0.25, label: '25%' },
  { value: 'print300', label: '300 DPI 환산' },
]

const BACKGROUNDS: { value: Background; label: string }[] = [
  { value: 'white', label: '흰색' },
  { value: 'transparent', label: '투명' },
]

function Radio<T extends string>({
  name,
  value,
  checked,
  label,
  onChange,
}: {
  name: string
  value: T
  checked: boolean
  label: string
  onChange: (v: T) => void
}) {
  return (
    <label className="flex items-center gap-1.5 cursor-pointer">
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={() => onChange(value)}
        className="accent-[#6C63FF] cursor-pointer"
      />
      <span className="text-xs text-gray-700">{label}</span>
    </label>
  )
}

export default function OutputControls({
  params,
  imageFile,
  gifResult,
  isProcessing,
  progress,
  onGenerate,
  onCancel,
  onParamsChange,
  onDownload,
  onShare,
}: Props) {
  const outSize = imageFile ? outputDims(imageFile, params) : null
  const memMB = imageFile ? Math.round(estimateMemory(imageFile, params) / 1048576) : 0
  const deviceGB = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  // 기기 메모리의 1/4 또는 300MB를 넘으면 경고
  const memLimitMB = deviceGB ? Math.min(300, deviceGB * 256) : 300
  const memWarn = memMB > memLimitMB
  const formatHint = FORMATS.find((f) => f.value === params.outputFormat)?.hint

  return (
    <section aria-label="출력 설정" className="flex flex-col h-full">
      <h2 className="text-sm font-semibold text-gray-700 mb-2">출력 설정</h2>

      <div className="rounded-xl border border-gray-200 bg-[#F5F5F5] p-4 flex flex-col gap-3 flex-1">
        {/* 포맷 */}
        <div>
          <p className="text-xs text-gray-600 mb-1.5">출력 포맷</p>
          <div className="flex gap-3" role="radiogroup" aria-label="출력 포맷 선택">
            {FORMATS.map((f) => (
              <Radio
                key={f.value}
                name="outputFormat"
                value={f.value}
                label={f.label}
                checked={params.outputFormat === f.value}
                onChange={(v) => onParamsChange({ outputFormat: v })}
              />
            ))}
          </div>
          {formatHint && <p className="text-[10px] text-gray-400 mt-1">{formatHint}</p>}
          {params.outputFormat === 'APNG' && (
            <label className="flex items-center gap-1.5 mt-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={params.apngCompact}
                onChange={(e) => onParamsChange({ apngCompact: e.target.checked })}
                className="accent-[#6C63FF] cursor-pointer"
              />
              <span className="text-xs text-gray-700">용량 줄이기 (256색)</span>
            </label>
          )}
        </div>

        {/* 배경 */}
        <div>
          <p className="text-xs text-gray-600 mb-1.5">배경</p>
          <div className="flex gap-3" role="radiogroup" aria-label="배경 선택">
            {BACKGROUNDS.map((b) => (
              <Radio
                key={b.value}
                name="background"
                value={b.value}
                label={b.label}
                checked={params.background === b.value}
                onChange={(v) => onParamsChange({ background: v })}
              />
            ))}
          </div>
          {params.background === 'transparent' && params.outputFormat === 'GIF' && (
            <p className="text-[10px] text-amber-600 mt-1">
              GIF 투명은 가장자리가 거칠 수 있어요. 깔끔한 투명은 APNG를 추천해요.
            </p>
          )}
        </div>

        {/* 여백 */}
        <div>
          <label htmlFor="padding" className="text-xs text-gray-600 mb-1.5 flex justify-between">
            <span>가장자리 여백</span>
            <span className="font-semibold text-[#6C63FF]">{params.padding}px</span>
          </label>
          <input
            id="padding"
            type="range"
            min={PADDING_LIMITS.min}
            max={PADDING_LIMITS.max}
            step={PADDING_LIMITS.step}
            value={params.padding}
            onChange={(e) => onParamsChange({ padding: Number(e.target.value) })}
            className="w-full accent-[#6C63FF] cursor-pointer"
          />
          <p className="text-[10px] text-gray-400">테두리에 닿은 선이 늘어나 보이면 여백을 주세요</p>
        </div>

        {/* 출력 크기 */}
        <div>
          <label htmlFor="output-scale" className="text-xs text-gray-600 mb-1.5 block">
            출력 크기
          </label>
          <select
            id="output-scale"
            value={String(params.outputScale)}
            onChange={(e) => {
              const v = e.target.value
              onParamsChange({ outputScale: v === 'print300' ? 'print300' : (Number(v) as OutputScale) })
            }}
            className="w-full text-xs rounded-md border border-gray-300 bg-white px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#6C63FF]"
          >
            {SCALES.map((s) => (
              <option
                key={String(s.value)}
                value={String(s.value)}
                disabled={s.value === 'print300' && !imageFile?.dpi}
              >
                {s.label}
                {s.value === 'print300' && imageFile && !imageFile.dpi ? ' (DPI 정보 없음)' : ''}
              </option>
            ))}
          </select>
          {outSize && (
            <p className="text-[10px] text-gray-400 mt-1" data-testid="output-size">
              → {outSize.fullW} × {outSize.fullH} px · 메모리 약 {memMB}MB
            </p>
          )}
          {memWarn && (
            <p role="status" className="text-[10px] text-amber-600 mt-1">
              메모리를 많이 써서 휴대폰에서는 멈출 수 있어요. 50% 이하를 권장해요.
            </p>
          )}
        </div>

        {/* 버튼 */}
        <div className="flex flex-col gap-2 mt-auto">
          {isProcessing ? (
            <>
              <div
                className="w-full h-2 rounded-full bg-gray-200 overflow-hidden"
                role="progressbar"
                aria-label="생성 진행률"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round((progress ?? 0) * 100)}
              >
                <div
                  className="h-full bg-[#6C63FF] transition-[width] duration-150"
                  style={{ width: `${Math.round((progress ?? 0) * 100)}%` }}
                />
              </div>
              <button
                onClick={onCancel}
                className="w-full py-3 rounded-xl text-sm font-semibold border border-gray-300 text-gray-600 bg-white hover:bg-gray-50 transition-colors duration-200 cursor-pointer"
              >
                취소
              </button>
            </>
          ) : (
            <button
              onClick={onGenerate}
              disabled={!imageFile}
              className={[
                'w-full py-3 rounded-xl text-sm font-semibold transition-colors duration-200',
                imageFile
                  ? 'bg-[#6C63FF] text-white hover:bg-[#5b52e0] active:bg-[#4e47c8] cursor-pointer'
                  : 'bg-gray-200 text-gray-400 cursor-not-allowed',
              ].join(' ')}
            >
              {params.outputFormat} 생성하기
            </button>
          )}

          {gifResult && !isProcessing && (
            <button
              onClick={onDownload}
              aria-label={`다운로드: ${gifResult.filename}`}
              className="w-full py-3 rounded-xl text-sm font-semibold border border-[#6C63FF] text-[#6C63FF] hover:bg-purple-50 transition-colors duration-200 cursor-pointer"
            >
              다운로드 · {formatBytes(gifResult.blob.size)}
            </button>
          )}
          {gifResult && !isProcessing && onShare && (
            <button
              onClick={onShare}
              className="w-full py-2.5 rounded-xl text-sm font-semibold text-gray-600 border border-gray-300 bg-white hover:bg-gray-50 transition-colors duration-200 cursor-pointer"
            >
              공유하기
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
