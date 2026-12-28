import { useCallback } from 'react'
import * as RadixSlider from '@radix-ui/react-slider'
import { BoilStyle, EffectParams, ProcessingParams } from '../types'
import { LINE_SENSITIVITY_LIMITS, PARAM_LIMITS } from '../constants/presets'
import { useT, type Messages } from '../i18n'

interface Props {
  params: ProcessingParams
  onChange: (params: Partial<ProcessingParams>) => void
  /** 같은 설정으로 노이즈 패턴만 새로 뽑기 */
  onReroll?: () => void
  /** 현재 설정 링크 복사 */
  onCopyLink?: () => void
  /** 예전 세기 계산(calc 1)을 새 계산으로 바꾸기 */
  onModernize?: () => void
}

interface SliderConfig {
  key: keyof EffectParams
  label: string
  min: number
  max: number
  step: number
  format: (v: number) => string
}

const FORMATTERS: Record<keyof EffectParams, (v: number) => string> = {
  frameCount: (v) => `${v}`,
  fps: (v) => `${v}`,
  strength: (v) => v.toFixed(1),
  scale: (v) => `${v}`,
  blurRatio: (v) => v.toFixed(2),
}

function sliders(t: Messages): SliderConfig[] {
  return (Object.keys(FORMATTERS) as (keyof EffectParams)[]).map((key) => ({
    key,
    label: t.params[key],
    format: FORMATTERS[key],
    ...PARAM_LIMITS[key],
  }))
}

function styles(t: Messages): { value: BoilStyle; label: string; hint: string }[] {
  return [
    { value: 'jitter', label: t.params.jitter, hint: t.params.jitterHint },
    { value: 'smooth', label: t.params.smooth, hint: t.params.smoothHint },
  ]
}

export default function ParameterSliders({ params, onChange, onReroll, onCopyLink, onModernize }: Props) {
  const t = useT()
  const SLIDERS = sliders(t)
  const STYLES = styles(t)
  const handleChange = useCallback(
    (key: keyof ProcessingParams, value: number) => {
      onChange({ [key]: value })
    },
    [onChange],
  )

  return (
    <section aria-label={t.params.region}>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-ink-secondary">{t.params.title}</h2>
        <div className="flex gap-1.5">
        {onCopyLink && (
          <button
            type="button"
            onClick={onCopyLink}
            title={t.params.copyLinkTitle}
            className="text-xs font-medium px-2.5 py-1 rounded-md border border-line text-ink-secondary hover:border-brand hover:text-brand transition-colors duration-200 cursor-pointer"
          >
            {t.params.copyLink}
          </button>
        )}
        {onReroll && (
          <button
            type="button"
            onClick={onReroll}
            title={t.params.rerollTitle}
            className="text-xs font-medium px-2.5 py-1 rounded-md border border-line text-ink-secondary hover:border-brand hover:text-brand transition-colors duration-200 cursor-pointer"
          >
            {t.params.reroll}
          </button>
        )}
        </div>
      </div>
      {params.calc === 1 && onModernize && (
        <p role="status" className="mb-3 text-xs text-ink-secondary">
          {t.params.oldCalc}{' '}
          <button type="button" onClick={onModernize} className="font-semibold text-brand underline cursor-pointer">
            {t.params.oldCalcSwitch}
          </button>
        </p>
      )}
      <div className="space-y-4">
        {SLIDERS.map((slider) => {
          const value = params[slider.key] as number

          return (
            <div key={slider.key}>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor={`slider-${slider.key}`}
                  className="text-xs font-medium text-ink-secondary"
                >
                  {slider.label}
                </label>
                <span
                  className="text-xs font-semibold text-brand min-w-[3rem] text-right"
                  aria-live="polite"
                  aria-label={t.params.currentValue(slider.label, slider.format(value))}
                >
                  {slider.format(value)}
                </span>
              </div>

              <RadixSlider.Root
                id={`slider-${slider.key}`}
                className="relative flex items-center select-none touch-none w-full h-5"
                min={slider.min}
                max={slider.max}
                step={slider.step}
                value={[value]}
                onValueChange={([v]) => handleChange(slider.key, v)}
                aria-label={slider.label}
              >
                <RadixSlider.Track className="bg-surface-strong relative grow rounded-full h-1.5">
                  <RadixSlider.Range className="absolute bg-brand rounded-full h-full" />
                </RadixSlider.Track>
                <RadixSlider.Thumb
                  className={[
                    'block w-4 h-4 bg-brand rounded-full shadow-md',
                    'cursor-pointer transition-colors duration-200',
                    'hover:bg-brand-hover focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-1',
                  ].join(' ')}
                  aria-label={slider.label}
                />
              </RadixSlider.Root>

              <div className="flex justify-between mt-0.5">
                <span className="text-micro text-ink-subtle">{slider.format(slider.min)}</span>
                <span className="text-micro text-ink-subtle">{slider.format(slider.max)}</span>
              </div>
            </div>
          )
        })}
      </div>

      {/* 효과 옵션: 떨림 방식 / 선만 떨기 */}
      <div className="mt-5 pt-4 border-t border-line-subtle space-y-4">
        <div>
          <p className="text-xs font-medium text-ink-secondary mb-1.5">{t.params.style}</p>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t.params.style}>
            {STYLES.map((st) => {
              const active = params.style === st.value
              return (
                <button
                  key={st.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onChange({ style: st.value })}
                  className={[
                    'rounded-lg border px-3 py-2 text-left transition-colors duration-200 cursor-pointer',
                    active
                      ? 'border-brand bg-brand-subtle text-brand'
                      : 'border-line text-ink-secondary hover:border-brand',
                  ].join(' ')}
                >
                  <span className="block text-xs font-semibold">{st.label}</span>
                  <span className="block text-micro text-ink-subtle">{st.hint}</span>
                </button>
              )
            })}
          </div>
          {params.style === 'smooth' && params.frameCount < 6 && (
            <p className="text-micro text-warning mt-1">{t.params.smoothWarn}</p>
          )}
        </div>

        <div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={params.lineOnly}
              onChange={(e) => onChange({ lineOnly: e.target.checked })}
              className="accent-brand cursor-pointer w-4 h-4"
            />
            <span className="text-xs font-medium text-ink-secondary">{t.params.lineOnly}</span>
            <span className="text-micro text-ink-subtle">{t.params.lineOnlyHint}</span>
          </label>
          {params.lineOnly && (
            <div className="mt-2 pl-6">
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="line-sensitivity" className="text-caption text-ink-muted">
                  {t.params.lineSensitivity}
                </label>
                <span className="text-caption font-semibold text-brand">
                  {Math.round(params.lineSensitivity * 100)}%
                </span>
              </div>
              <input
                id="line-sensitivity"
                type="range"
                min={LINE_SENSITIVITY_LIMITS.min}
                max={LINE_SENSITIVITY_LIMITS.max}
                step={LINE_SENSITIVITY_LIMITS.step}
                value={params.lineSensitivity}
                onChange={(e) => onChange({ lineSensitivity: Number(e.target.value) })}
                className="w-full accent-brand cursor-pointer"
              />
              <p className="text-micro text-ink-subtle">{t.params.lineSensitivityHint}</p>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
