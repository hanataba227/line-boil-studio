import { useRef } from 'react'
import type {
  Background,
  GIFResult,
  ImageFile,
  OutputFormat,
  OutputScale,
  ProcessingParams,
  SpriteLayout,
} from '../types'
import { estimateMemory, outputDims, sheetDims } from '../engine/encoder'
import { formatBytes } from '../utils/format'
import { PADDING_LIMITS } from '../constants/presets'
import { useT, type Messages } from '../i18n'
import { supportsMp4 } from '../engine/mp4-dims'
import { BATCH_MAX_FILES } from '../engine/batch-limits'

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
  /** C8: 여러 장을 현재 설정으로 만들어 ZIP 저장 */
  onBatch?: (files: File[]) => void
  /** 일괄 처리 중 "i / n장" 표시 */
  batchStatus?: string | null
}

interface FormatOption {
  value: OutputFormat
  label: string
  hint: string
}

/** 애니메이션 한 파일 / 프레임 따로 — 두 묶음으로 보여 준다 */
function formatGroups(t: Messages): { label: string; items: FormatOption[] }[] {
  return [
    {
      label: t.output.formatAnim,
      items: [
        { value: 'GIF', label: 'GIF', hint: t.output.gifHint },
        { value: 'APNG', label: 'APNG', hint: t.output.apngHint },
        // C7: WebCodecs가 있는 브라우저에서만
        ...(supportsMp4() ? [{ value: 'MP4' as const, label: 'MP4', hint: t.output.mp4Hint }] : []),
      ],
    },
    {
      label: t.output.formatFrames,
      items: [
        { value: 'PNG_SEQ', label: t.output.formatLabel('PNG_SEQ'), hint: t.output.pngSeqHint },
        { value: 'SPRITE', label: t.output.formatLabel('SPRITE'), hint: t.output.spriteHint },
      ],
    },
  ]
}

function layouts(t: Messages): { value: SpriteLayout; label: string }[] {
  return [
    { value: 'grid', label: t.output.spriteGrid },
    { value: 'row', label: t.output.spriteRow },
  ]
}

function scales(t: Messages): { value: OutputScale; label: string }[] {
  return [
    { value: 1, label: t.output.sizeOriginal },
    { value: 0.75, label: '75%' },
    { value: 0.5, label: '50%' },
    { value: 0.25, label: '25%' },
    { value: 'print300', label: t.output.sizePrint },
  ]
}

function backgrounds(t: Messages): { value: Background; label: string }[] {
  return [
    { value: 'white', label: t.common.white },
    { value: 'transparent', label: t.common.transparent },
  ]
}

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
        className="accent-brand cursor-pointer"
      />
      <span className="text-xs text-ink-secondary">{label}</span>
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
  onBatch,
  batchStatus,
}: Props) {
  const batchRef = useRef<HTMLInputElement>(null)
  const t = useT()
  const GROUPS = formatGroups(t)
  const SCALES = scales(t)
  const BACKGROUNDS = backgrounds(t)
  const outSize = imageFile ? outputDims(imageFile, params) : null
  const memMB = imageFile ? Math.round(estimateMemory(imageFile, params) / 1048576) : 0
  const deviceGB = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  // 기기 메모리의 1/4 또는 300MB를 넘으면 경고
  const memLimitMB = deviceGB ? Math.min(300, deviceGB * 256) : 300
  const memWarn = memMB > memLimitMB
  const formatHint = GROUPS.flatMap((g) => g.items).find((f) => f.value === params.outputFormat)?.hint
  const isSprite = params.outputFormat === 'SPRITE'
  const sheet = imageFile && isSprite ? sheetDims(imageFile, params) : null
  const tooBig = !!sheet?.tooBig
  const canGenerate = !!imageFile && !tooBig

  return (
    <section aria-label={t.output.region} className="flex flex-col h-full">
      <h2 className="text-sm font-semibold text-ink-secondary mb-2">{t.output.title}</h2>

      <div className="rounded-xl border border-line bg-surface-muted p-4 flex flex-col gap-3 flex-1">
        {/* 포맷 */}
        <div>
          <p className="text-xs text-ink-secondary mb-1.5">{t.output.format}</p>
          <div className="flex flex-col gap-2" role="radiogroup" aria-label={t.output.formatGroup}>
            {GROUPS.map((g) => (
              <div key={g.label}>
                <span className="block text-micro text-ink-subtle mb-1">{g.label}</span>
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                  {g.items.map((f) => (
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
              </div>
            ))}
          </div>
          {formatHint && <p className="text-micro text-ink-subtle mt-1">{formatHint}</p>}
          {params.outputFormat === 'APNG' && (
            <label className="flex items-center gap-1.5 mt-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={params.apngCompact}
                onChange={(e) => onParamsChange({ apngCompact: e.target.checked })}
                className="accent-brand cursor-pointer"
              />
              <span className="text-xs text-ink-secondary">{t.output.apngCompact}</span>
            </label>
          )}
        </div>

        {/* 스프라이트 시트 배치 */}
        {isSprite && (
          <div>
            <p className="text-xs text-ink-secondary mb-1.5">{t.output.spriteLayout}</p>
            <div className="flex gap-3" role="radiogroup" aria-label={t.output.spriteLayoutGroup}>
              {layouts(t).map((l) => (
                <Radio
                  key={l.value}
                  name="spriteLayout"
                  value={l.value}
                  label={l.label}
                  checked={params.spriteLayout === l.value}
                  onChange={(v) => onParamsChange({ spriteLayout: v })}
                />
              ))}
            </div>
          </div>
        )}

        {/* 배경 */}
        <div>
          <p className="text-xs text-ink-secondary mb-1.5">{t.output.background}</p>
          <div className="flex gap-3" role="radiogroup" aria-label={t.output.backgroundGroup}>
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
            <p className="text-micro text-warning mt-1">
              {t.output.gifTransparentWarn}
            </p>
          )}
          {params.background === 'transparent' && params.outputFormat === 'MP4' && (
            <p className="text-micro text-warning mt-1">{t.output.mp4TransparentWarn}</p>
          )}
        </div>

        {/* 여백 */}
        <div>
          <label htmlFor="padding" className="text-xs text-ink-secondary mb-1.5 flex justify-between">
            <span>{t.output.padding}</span>
            <span className="font-semibold text-brand">{params.padding}px</span>
          </label>
          <input
            id="padding"
            type="range"
            min={PADDING_LIMITS.min}
            max={PADDING_LIMITS.max}
            step={PADDING_LIMITS.step}
            value={params.padding}
            onChange={(e) => onParamsChange({ padding: Number(e.target.value) })}
            className="w-full accent-brand cursor-pointer"
          />
          <p className="text-micro text-ink-subtle">{t.output.paddingHint}</p>
        </div>

        {/* 출력 크기 */}
        <div>
          <label htmlFor="output-scale" className="text-xs text-ink-secondary mb-1.5 block">
            {t.output.size}
          </label>
          <select
            id="output-scale"
            value={String(params.outputScale)}
            onChange={(e) => {
              const v = e.target.value
              onParamsChange({ outputScale: v === 'print300' ? 'print300' : (Number(v) as OutputScale) })
            }}
            className="w-full text-xs rounded-md border border-line-strong bg-surface px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-brand"
          >
            {SCALES.map((s) => (
              <option
                key={String(s.value)}
                value={String(s.value)}
                disabled={s.value === 'print300' && !imageFile?.dpi}
              >
                {s.label}
                {s.value === 'print300' && imageFile && !imageFile.dpi ? t.output.noDpi : ''}
              </option>
            ))}
          </select>
          {outSize && (
            <p className="text-micro text-ink-subtle mt-1" data-testid="output-size">
              {t.output.sizeInfo(outSize.fullW, outSize.fullH, memMB)}
            </p>
          )}
          {sheet && !tooBig && (
            <p className="text-micro text-ink-subtle mt-0.5" data-testid="sheet-size">
              {t.output.sheetInfo(sheet.cols, sheet.rows, sheet.width, sheet.height)}
            </p>
          )}
          {sheet && tooBig && (
            <p role="alert" className="text-micro text-danger mt-1">
              {t.output.spriteTooBig(sheet.width, sheet.height)}
            </p>
          )}
          {memWarn && (
            <p role="status" className="text-micro text-warning mt-1">
              {t.output.memWarn}
            </p>
          )}
        </div>

        {/* 버튼 */}
        <div className="flex flex-col gap-2 mt-auto">
          {isProcessing ? (
            <>
              <div
                className="w-full h-2 rounded-full bg-surface-strong overflow-hidden"
                role="progressbar"
                aria-label={t.output.progress}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round((progress ?? 0) * 100)}
              >
                <div
                  className="h-full bg-brand transition-[width] duration-150"
                  style={{ width: `${Math.round((progress ?? 0) * 100)}%` }}
                />
              </div>
              <button
                onClick={onCancel}
                className="w-full py-3 rounded-xl text-sm font-semibold border border-line-strong text-ink-secondary bg-surface hover:bg-surface-sunken transition-colors duration-200 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              {batchStatus && <p className="text-caption text-ink-muted text-center" role="status">{batchStatus}</p>}
            </>
          ) : (
            <button
              onClick={onGenerate}
              disabled={!canGenerate}
              className={[
                'w-full py-3 rounded-xl text-sm font-semibold transition-colors duration-200',
                canGenerate
                  ? 'bg-brand text-white hover:bg-brand-hover active:bg-brand-active cursor-pointer'
                  : 'bg-surface-strong text-ink-subtle cursor-not-allowed',
              ].join(' ')}
            >
              {t.output.generate(t.output.formatLabel(params.outputFormat))}
            </button>
          )}

          {gifResult && !isProcessing && (
            <button
              onClick={onDownload}
              aria-label={t.output.downloadLabel(gifResult.filename)}
              className="w-full py-3 rounded-xl text-sm font-semibold border border-brand text-brand hover:bg-brand-subtle transition-colors duration-200 cursor-pointer"
            >
              {t.output.download} · {formatBytes(gifResult.blob.size)}
            </button>
          )}
          {gifResult && !isProcessing && onShare && (
            <button
              onClick={onShare}
              className="w-full py-2.5 rounded-xl text-sm font-semibold text-ink-secondary border border-line-strong bg-surface hover:bg-surface-sunken transition-colors duration-200 cursor-pointer"
            >
              {t.output.share}
            </button>
          )}
          {onBatch && !isProcessing && (
            <>
              <button
                type="button"
                onClick={() => batchRef.current?.click()}
                title={t.output.batchTitle(BATCH_MAX_FILES)}
                className="text-caption text-ink-muted hover:text-brand cursor-pointer self-center"
              >
                {t.output.batch}
              </button>
              <input
                ref={batchRef}
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                aria-label={t.output.batch}
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? [])
                  e.target.value = ''
                  if (files.length) onBatch(files)
                }}
              />
            </>
          )}
        </div>
      </div>
    </section>
  )
}
