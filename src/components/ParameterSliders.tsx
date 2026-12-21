import { useCallback } from 'react'
import * as RadixSlider from '@radix-ui/react-slider'
import { BoilStyle, EffectParams, ProcessingParams } from '../types'
import { LINE_SENSITIVITY_LIMITS, PARAM_LIMITS } from '../constants/presets'

interface Props {
  params: ProcessingParams
  onChange: (params: Partial<ProcessingParams>) => void
  /** 같은 설정으로 노이즈 패턴만 새로 뽑기 */
  onReroll?: () => void
  /** 현재 설정 링크 복사 */
  onCopyLink?: () => void
}

interface SliderConfig {
  key: keyof EffectParams
  label: string
  min: number
  max: number
  step: number
  format: (v: number) => string
}

const LABELS: Record<keyof EffectParams, [string, (v: number) => string]> = {
  frameCount: ['프레임 수', (v) => `${v}`],
  fps: ['FPS', (v) => `${v}`],
  strength: ['변형 강도', (v) => v.toFixed(1)],
  scale: ['변형 규모 (Scale)', (v) => `${v}`],
  blurRatio: ['블러 강도', (v) => v.toFixed(2)],
}

const SLIDERS: SliderConfig[] = (Object.keys(LABELS) as (keyof EffectParams)[]).map((key) => ({
  key,
  label: LABELS[key][0],
  format: LABELS[key][1],
  ...PARAM_LIMITS[key],
}))

const STYLES: { value: BoilStyle; label: string; hint: string }[] = [
  { value: 'jitter', label: '끊어지게', hint: '손그림처럼 툭툭' },
  { value: 'smooth', label: '부드럽게', hint: '물결처럼 흐르듯' },
]

export default function ParameterSliders({ params, onChange, onReroll, onCopyLink }: Props) {
  const handleChange = useCallback(
    (key: keyof ProcessingParams, value: number) => {
      onChange({ [key]: value })
    },
    [onChange],
  )

  return (
    <section aria-label="파라미터 슬라이더">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-gray-700">파라미터</h2>
        <div className="flex gap-1.5">
        {onCopyLink && (
          <button
            type="button"
            onClick={onCopyLink}
            title="현재 설정과 떨림 패턴을 담은 링크 복사"
            className="text-xs font-medium px-2.5 py-1 rounded-md border border-gray-200 text-gray-600 hover:border-[#6C63FF] hover:text-[#6C63FF] transition-colors duration-200 cursor-pointer"
          >
            🔗 설정 링크 복사
          </button>
        )}
        {onReroll && (
          <button
            type="button"
            onClick={onReroll}
            title="같은 설정으로 떨림 패턴만 새로 뽑기"
            className="text-xs font-medium px-2.5 py-1 rounded-md border border-gray-200 text-gray-600 hover:border-[#6C63FF] hover:text-[#6C63FF] transition-colors duration-200 cursor-pointer"
          >
            🎲 다시 섞기
          </button>
        )}
        </div>
      </div>
      <div className="space-y-4">
        {SLIDERS.map((slider) => {
          const value = params[slider.key] as number

          return (
            <div key={slider.key}>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor={`slider-${slider.key}`}
                  className="text-xs font-medium text-gray-600"
                >
                  {slider.label}
                </label>
                <span
                  className="text-xs font-semibold text-[#6C63FF] min-w-[3rem] text-right"
                  aria-live="polite"
                  aria-label={`${slider.label} 현재 값: ${slider.format(value)}`}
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
                <RadixSlider.Track className="bg-gray-200 relative grow rounded-full h-1.5">
                  <RadixSlider.Range className="absolute bg-[#6C63FF] rounded-full h-full" />
                </RadixSlider.Track>
                <RadixSlider.Thumb
                  className={[
                    'block w-4 h-4 bg-[#6C63FF] rounded-full shadow-md',
                    'cursor-pointer transition-colors duration-200',
                    'hover:bg-[#5b52e0] focus:outline-none focus:ring-2 focus:ring-[#6C63FF] focus:ring-offset-1',
                  ].join(' ')}
                  aria-label={slider.label}
                />
              </RadixSlider.Root>

              <div className="flex justify-between mt-0.5">
                <span className="text-[10px] text-gray-400">{slider.format(slider.min)}</span>
                <span className="text-[10px] text-gray-400">{slider.format(slider.max)}</span>
              </div>
            </div>
          )
        })}
      </div>

      {/* 효과 옵션: 떨림 방식 / 선만 떨기 */}
      <div className="mt-5 pt-4 border-t border-gray-100 space-y-4">
        <div>
          <p className="text-xs font-medium text-gray-600 mb-1.5">떨림 방식</p>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="떨림 방식">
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
                      ? 'border-[#6C63FF] bg-purple-50 text-[#6C63FF]'
                      : 'border-gray-200 text-gray-600 hover:border-[#6C63FF]',
                  ].join(' ')}
                >
                  <span className="block text-xs font-semibold">{st.label}</span>
                  <span className="block text-[10px] text-gray-400">{st.hint}</span>
                </button>
              )
            })}
          </div>
          {params.style === 'smooth' && params.frameCount < 6 && (
            <p className="text-[10px] text-amber-600 mt-1">부드럽게는 프레임 수 6 이상에서 자연스러워요.</p>
          )}
        </div>

        <div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={params.lineOnly}
              onChange={(e) => onChange({ lineOnly: e.target.checked })}
              className="accent-[#6C63FF] cursor-pointer w-4 h-4"
            />
            <span className="text-xs font-medium text-gray-700">선만 떨기</span>
            <span className="text-[10px] text-gray-400">어두운 선 주변만 움직이고 배경·면은 고정</span>
          </label>
          {params.lineOnly && (
            <div className="mt-2 pl-6">
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="line-sensitivity" className="text-[11px] text-gray-500">
                  선 인식 민감도
                </label>
                <span className="text-[11px] font-semibold text-[#6C63FF]">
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
                className="w-full accent-[#6C63FF] cursor-pointer"
              />
              <p className="text-[10px] text-gray-400">높일수록 연한 선까지 같이 움직여요</p>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
