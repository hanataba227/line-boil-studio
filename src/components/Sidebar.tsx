import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import * as RadixSlider from '@radix-ui/react-slider'
import type { EffectParams, ImageFile, PresetId, ProcessingParams, SavedPreset, StrengthLevel } from '../types'
import { loadCustomPresets, sanitizePresets, saveCustomPresets } from '../state/presets'
import { PARAM_LIMITS, PRESETS, STRENGTH_LEVELS, matchesPreset } from '../constants/presets'
import { useT, type Messages } from '../i18n'
import { usePresetThumbnails } from '../hooks/usePresetThumbnails'
import PresetCard from './PresetCard'

interface Props {
  params: ProcessingParams
  /** 현재 설정과 같은 기본 프리셋 (없으면 null) */
  activePreset: PresetId | null
  /** activePreset의 세기 단계 */
  activeLevel?: StrengthLevel | null
  /** level을 빼면 추천 단계 */
  onPresetSelect: (preset: PresetId, level?: StrengthLevel) => void
  /** 썸네일용 — 없으면 예시 이미지로 만든다 */
  imageFile?: ImageFile | null
  seed?: number
  onParamsChange?: (params: Partial<ProcessingParams>) => void
  /** 모든 설정을 기본값으로 */
  onReset?: () => void
}

interface MiniSliderConfig {
  key: keyof EffectParams
  label: string
  min: number
  max: number
  step: number
  format: (v: number) => string
}

function paramSliders(t: Messages): MiniSliderConfig[] {
  return [
    { key: 'frameCount', label: t.params.frameCount, ...PARAM_LIMITS.frameCount, format: (v) => `${v}` },
    { key: 'fps', label: t.params.fps, ...PARAM_LIMITS.fps, format: (v) => `${v}` },
    { key: 'strength', label: t.params.strength, ...PARAM_LIMITS.strength, format: (v) => v.toFixed(1) },
    { key: 'scale', label: t.params.scaleShort, ...PARAM_LIMITS.scale, format: (v) => `${v}` },
    { key: 'blurRatio', label: t.params.blurRatio, ...PARAM_LIMITS.blurRatio, format: (v) => v.toFixed(2) },
  ]
}

const EXPORT_APP = 'line-boil-studio'

function readText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error)
    r.readAsText(file)
  })
}

function generateId(): string {
  return `preset_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

type DraftParams = EffectParams

const DEFAULT_DRAFT: DraftParams = {
  frameCount: 3,
  fps: 8,
  strength: 1.0,
  scale: 32,
  blurRatio: 0.02,
}

export default function Sidebar({ params, activePreset, activeLevel = null, onPresetSelect, onParamsChange, onReset, imageFile = null, seed = 1 }: Props) {
  const t = useT()
  const PARAM_SLIDERS = paramSliders(t)
  const [customPresets, setCustomPresets] = useState<SavedPreset[]>([])
  const [isCreating, setIsCreating] = useState(false)
  const [newPresetName, setNewPresetName] = useState('')
  const [draftParams, setDraftParams] = useState<DraftParams>(DEFAULT_DRAFT)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [ioMessage, setIoMessage] = useState<string | null>(null)
  const importRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setCustomPresets(loadCustomPresets())
  }, [])

  // 썸네일: 기본 프리셋(고른 카드는 지금 세기, 나머지는 추천 세기) + 내 프리셋
  const thumbItems = useMemo(
    () => [
      ...PRESETS.map((p) => ({
        key: p.id,
        params: p.id === activePreset && activeLevel ? p.levels[activeLevel] : p.params,
      })),
      ...customPresets.map((p) => ({ key: p.id, params: p.params })),
    ],
    [customPresets, activePreset, activeLevel],
  )
  const thumbs = usePresetThumbnails(imageFile, thumbItems, seed)

  /** 기본 프리셋과 겹치지 않을 때만, 현재 설정과 같은 내 프리셋 */
  const activeCustomId = activePreset ? null : (customPresets.find((p) => matchesPreset(params, p.params))?.id ?? null)
  const activeName = activePreset
    ? t.presets[activePreset].name
    : (customPresets.find((p) => p.id === activeCustomId)?.name ?? null)
  const modeLabel = (params.style === 'smooth' ? t.params.smooth : t.params.jitter) + (params.lineOnly ? t.sidebar.lineOnlySuffix : '')

  const handleCustomPresetClick = useCallback(
    (saved: SavedPreset) => {
      if (onParamsChange) {
        onParamsChange(saved.params)
      }
    },
    [onParamsChange],
  )

  const handleStartCreate = useCallback(() => {
    setDraftParams({
      frameCount: params.frameCount,
      fps: params.fps,
      strength: params.strength,
      scale: params.scale,
      blurRatio: params.blurRatio,
    })
    setIsCreating(true)
    setNewPresetName('')
  }, [params])

  const handleCancelCreate = useCallback(() => {
    setIsCreating(false)
    setNewPresetName('')
  }, [])

  const handleDraftChange = useCallback((key: keyof DraftParams, value: number) => {
    setDraftParams((prev) => ({ ...prev, [key]: value }))
  }, [])

  const handleSavePreset = useCallback(() => {
    const trimmed = newPresetName.trim()
    if (!trimmed) return

    // 효과 값은 폼에서, 떨림 방식은 현재 설정에서
    const newPreset: SavedPreset = {
      id: generateId(),
      name: trimmed,
      params: {
        ...draftParams,
        style: params.style,
        lineOnly: params.lineOnly,
        lineSensitivity: params.lineSensitivity,
        calc: params.calc,
      },
      createdAt: Date.now(),
    }

    const updated = [...customPresets, newPreset]
    setCustomPresets(updated)
    saveCustomPresets(updated)
    setIsCreating(false)
    setNewPresetName('')
  }, [newPresetName, draftParams, customPresets, params.style, params.lineOnly, params.lineSensitivity, params.calc])

  const handleDeletePreset = useCallback(
    (id: string) => {
      const updated = customPresets.filter((p) => p.id !== id)
      setCustomPresets(updated)
      saveCustomPresets(updated)
    },
    [customPresets],
  )

  const handleStartRename = useCallback((saved: SavedPreset) => {
    setRenamingId(saved.id)
    setRenameValue(saved.name)
  }, [])

  // C5: 내 프리셋 JSON 내보내기 / 가져오기 (계정 대신 파일로 백업·공유)
  const handleExport = useCallback(() => {
    const blob = new Blob(
      [JSON.stringify({ app: EXPORT_APP, version: 2, presets: customPresets }, null, 2)],
      { type: 'application/json' },
    )
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'line-boil-presets.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }, [customPresets])

  const handleImportFile = useCallback(
    async (file: File) => {
      try {
        const data = JSON.parse(await readText(file))
        const incoming = sanitizePresets(Array.isArray(data) ? data : data?.presets)
        if (incoming.length === 0) {
          setIoMessage(t.sidebar.importNone)
          return
        }
        // 같은 id는 새 id로 — 기존 프리셋을 덮어쓰지 않는다
        const ids = new Set(customPresets.map((p) => p.id))
        const merged = [
          ...customPresets,
          ...incoming.map((p) => (ids.has(p.id) ? { ...p, id: generateId() } : p)),
        ]
        setCustomPresets(merged)
        saveCustomPresets(merged)
        setIoMessage(t.sidebar.imported(incoming.length))
      } catch {
        setIoMessage(t.sidebar.importInvalid)
      }
    },
    [customPresets, t],
  )

  const handleConfirmRename = useCallback(() => {
    const trimmed = renameValue.trim()
    if (!trimmed || !renamingId) {
      setRenamingId(null)
      return
    }
    const updated = customPresets.map((p) =>
      p.id === renamingId ? { ...p, name: trimmed } : p,
    )
    setCustomPresets(updated)
    saveCustomPresets(updated)
    setRenamingId(null)
  }, [renameValue, renamingId, customPresets])

  return (
    <div className="p-4 space-y-5">
      {/* 섹션 1: 프리셋 */}
      <section aria-label={t.sidebar.presets}>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-xs font-semibold text-ink-muted uppercase tracking-wider">{t.sidebar.presets}</h3>
          {!activeName && (
            <span className="text-micro font-semibold px-2 py-0.5 rounded-full bg-surface-strong text-ink-secondary">
              {t.sidebar.custom}
            </span>
          )}
        </div>

        {/* 기본 프리셋: 모바일은 가로 스크롤 한 줄, md+는 세로 목록 */}
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 md:mx-0 md:px-0 md:pb-0 md:flex-col md:overflow-visible">
          {PRESETS.map((preset) => {
            const { name, desc } = t.presets[preset.id]
            return (
              <PresetCard
                key={preset.id}
                name={name}
                desc={desc}
                frames={thumbs[preset.id]}
                fps={preset.params.fps}
                active={activePreset === preset.id}
                // 이미 고른 카드를 다시 눌러도 고른 세기는 그대로 둔다
                onSelect={() =>
                  activePreset === preset.id && activeLevel
                    ? onPresetSelect(preset.id, activeLevel)
                    : onPresetSelect(preset.id)
                }
                ariaLabel={t.sidebar.switchTo(name)}
                className="w-52 shrink-0 md:w-full"
              />
            )
          })}
        </div>

        {/* 고른 기본 프리셋의 세기 */}
        {activePreset && (
          <div className="mt-3 flex items-center gap-2">
            <span className="text-xs font-medium text-ink-secondary shrink-0">{t.sidebar.level}</span>
            <div className="flex flex-1 gap-1" role="radiogroup" aria-label={t.sidebar.level}>
              {STRENGTH_LEVELS.map((level) => {
                const active = level === activeLevel
                const recommended = PRESETS.find((p) => p.id === activePreset)?.recommended === level
                return (
                  <button
                    key={level}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onPresetSelect(activePreset, level)}
                    className={[
                      'flex-1 rounded-md border px-1 py-1.5 text-xs font-medium transition-colors duration-200 cursor-pointer',
                      active ? 'border-brand bg-brand-subtle text-brand' : 'border-line text-ink-secondary hover:border-brand',
                    ].join(' ')}
                  >
                    {t.sidebar.levels[level]}
                    {recommended && <span className="block text-micro text-ink-muted">{t.sidebar.recommended}</span>}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* 사용자 저장 프리셋 */}
        {customPresets.length > 0 && (
          <div className="mt-3">
            <p className="text-micro font-semibold text-ink-subtle uppercase tracking-wider mb-1.5">
              {t.sidebar.myPresets}
            </p>
            <div className="flex flex-col gap-1.5">
              {customPresets.map((saved) => (
                <div key={saved.id} className="flex items-center gap-1">
                  {renamingId === saved.id ? (
                    <input
                      type="text"
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onBlur={handleConfirmRename}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleConfirmRename()
                        if (e.key === 'Escape') setRenamingId(null)
                      }}
                      className="flex-1 py-1 px-2 rounded-lg text-xs font-medium border border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                      autoFocus
                    />
                  ) : (
                    <PresetCard
                      name={saved.name}
                      frames={thumbs[saved.id]}
                      fps={saved.params.fps}
                      active={activeCustomId === saved.id}
                      onSelect={() => handleCustomPresetClick(saved)}
                      ariaLabel={t.sidebar.switchTo(saved.name)}
                      className="flex-1 min-w-0"
                    />
                  )}
                  <button
                    onClick={() => handleStartRename(saved)}
                    aria-label={t.sidebar.rename(saved.name)}
                    className="p-1 rounded text-ink-subtle hover:text-brand hover:bg-brand-subtle transition-colors duration-200 cursor-pointer"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                      <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                    </svg>
                  </button>
                  <button
                    onClick={() => handleDeletePreset(saved.id)}
                    aria-label={t.sidebar.remove(saved.name)}
                    className="p-1 rounded text-ink-subtle hover:text-danger hover:bg-danger-subtle transition-colors duration-200 cursor-pointer"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="h-3.5 w-3.5"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                    >
                      <path
                        fillRule="evenodd"
                        d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                        clipRule="evenodd"
                      />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-2 flex items-center gap-3 text-caption">
          {customPresets.length > 0 && (
            <button onClick={handleExport} className="text-ink-subtle hover:text-brand cursor-pointer">
              {t.sidebar.export}
            </button>
          )}
          <button onClick={() => importRef.current?.click()} className="text-ink-subtle hover:text-brand cursor-pointer">
            {t.sidebar.import}
          </button>
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label={t.sidebar.importLabel}
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) handleImportFile(f)
              e.target.value = ''
            }}
          />
        </div>
        {ioMessage && <p className="mt-1 text-caption text-ink-muted" role="status">{ioMessage}</p>}
      </section>

      {/* 섹션 2: 프리셋 만들기 */}
      <section aria-label={t.sidebar.create}>
        <h3 className="text-xs font-semibold text-ink-muted uppercase tracking-wider mb-2">
          {t.sidebar.create}
        </h3>

        {!isCreating ? (
          <button
            onClick={handleStartCreate}
            className="w-full py-2 px-3 rounded-lg text-xs font-medium text-center cursor-pointer transition-colors duration-200 border-2 border-dashed border-line-strong text-ink-muted hover:border-brand hover:text-brand"
          >
            {t.sidebar.createNew}
          </button>
        ) : (
          <div className="bg-surface-muted rounded-lg p-3 space-y-3">
            {/* 이름 입력 */}
            <div>
              <label htmlFor="preset-name" className="sr-only">
                {t.sidebar.name}
              </label>
              <input
                id="preset-name"
                type="text"
                placeholder={t.sidebar.namePlaceholder}
                value={newPresetName}
                onChange={(e) => setNewPresetName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSavePreset()
                  if (e.key === 'Escape') handleCancelCreate()
                }}
                className="w-full px-2.5 py-1.5 rounded-md border border-line-strong text-xs focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent"
                autoFocus
              />
            </div>

            {/* 미니 슬라이더 + 숫자 입력 */}
            <div className="space-y-2.5">
              {PARAM_SLIDERS.map((slider) => {
                const value = draftParams[slider.key]
                return (
                  <div key={slider.key}>
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="text-caption text-ink-muted">{slider.label}</span>
                      <input
                        type="number"
                        value={slider.format(value)}
                        min={slider.min}
                        max={slider.max}
                        step={slider.step}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value)
                          if (!isNaN(v)) {
                            handleDraftChange(slider.key, Math.min(slider.max, Math.max(slider.min, v)))
                          }
                        }}
                        className="w-14 px-1 py-0.5 rounded border border-line-strong text-caption font-medium text-ink-strong text-right focus:outline-none focus:ring-1 focus:ring-brand focus:border-transparent"
                      />
                    </div>
                    <RadixSlider.Root
                      className="relative flex items-center select-none touch-none w-full h-3"
                      min={slider.min}
                      max={slider.max}
                      step={slider.step}
                      value={[value]}
                      onValueChange={([v]) => handleDraftChange(slider.key, v)}
                    >
                      <RadixSlider.Track className="bg-surface-stronger relative grow rounded-full h-1">
                        <RadixSlider.Range className="absolute bg-brand rounded-full h-full" />
                      </RadixSlider.Track>
                      <RadixSlider.Thumb className="block w-3 h-3 bg-brand rounded-full shadow cursor-pointer hover:bg-brand-hover focus:outline-none" />
                    </RadixSlider.Root>
                  </div>
                )
              })}
            </div>

            <p className="text-caption text-ink-muted">{t.sidebar.createMode(modeLabel)}</p>

            {/* 저장 / 취소 버튼 */}
            <div className="flex gap-2">
              <button
                onClick={handleSavePreset}
                disabled={!newPresetName.trim()}
                className={[
                  'flex-1 py-1.5 rounded-md text-xs font-medium transition-colors duration-200 cursor-pointer',
                  newPresetName.trim()
                    ? 'bg-brand text-white hover:bg-brand-hover'
                    : 'bg-surface-strong text-ink-subtle cursor-not-allowed',
                ].join(' ')}
              >
                {t.common.save}
              </button>
              <button
                onClick={handleCancelCreate}
                className="flex-1 py-1.5 rounded-md text-xs font-medium text-ink-muted bg-surface border border-line-strong hover:bg-surface-sunken transition-colors duration-200 cursor-pointer"
              >
                {t.common.cancel}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 섹션 3: 현재 설정 */}
      <section aria-label={t.sidebar.current}>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-xs font-semibold text-ink-muted uppercase tracking-wider">{t.sidebar.current}</h3>
          {onReset && (
            <button
              onClick={onReset}
              className="text-caption text-ink-subtle hover:text-brand cursor-pointer"
              title={t.sidebar.resetTitle}
            >
              {t.sidebar.reset}
            </button>
          )}
        </div>
        <div className="bg-surface-muted rounded-lg p-3 space-y-1.5">
          <div className="flex items-center justify-between pb-1.5 border-b border-line">
            <span className="text-xs text-ink-muted">{t.sidebar.activePreset}</span>
            <span
              className={[
                'text-xs font-semibold px-2 py-0.5 rounded-full',
                activeName ? 'bg-brand text-white' : 'bg-surface-strong text-ink-secondary',
              ].join(' ')}
            >
              {activeName ?? t.sidebar.custom}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-ink-muted">{t.sidebar.style}</span>
            <span className="text-xs font-medium text-ink-strong">{modeLabel}</span>
          </div>
          {PARAM_SLIDERS.map(({ key, label, format }) => (
            <div key={key} className="flex items-center justify-between">
              <span className="text-xs text-ink-muted">{label}</span>
              <span className="text-xs font-medium text-ink-strong">
                {format(params[key])}
              </span>
            </div>
          ))}
          <div className="flex items-center justify-between">
            <span className="text-xs text-ink-muted">{t.sidebar.format}</span>
            <span className="text-xs font-medium text-ink-strong">
              {t.output.formatLabel(params.outputFormat)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-ink-muted">{t.sidebar.size}</span>
            <span className="text-xs font-medium text-ink-strong">
              {params.canvasRatio !== 'original' && params.canvasSize === 'sns'
                ? t.output.canvasSizeSns
                : params.outputScale === 'print300'
                ? t.sidebar.sizePrint
                : `${Math.round(params.outputScale * 100)}%`}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-ink-muted">{t.output.canvasRatio}</span>
            <span className="text-xs font-medium text-ink-strong">
              {params.canvasRatio === 'original' ? t.common.original : params.canvasRatio}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-ink-muted">{t.sidebar.background}</span>
            <span className="text-xs font-medium text-ink-strong">
              {params.background === 'transparent'
                ? t.common.transparent
                : params.background === 'color'
                  ? params.backgroundColor
                  : t.common.white}
            </span>
          </div>
        </div>
      </section>
    </div>
  )
}
