import { useCallback } from 'react'
import * as RadixSlider from '@radix-ui/react-slider'
import { EffectParams, ProcessingParams } from '../types'
import { PARAM_LIMITS } from '../constants/presets'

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
    </section>
  )
}
