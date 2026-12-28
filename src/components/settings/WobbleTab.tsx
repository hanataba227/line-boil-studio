import type { ProcessingParams } from '../../types'
import { LINE_SENSITIVITY_LIMITS, PARAM_LIMITS } from '../../constants/presets'
import { useT } from '../../i18n'
import { Check } from '../ui/Check'
import { Choice } from '../ui/Choice'
import { Range } from '../ui/Range'

interface Props {
  params: ProcessingParams
  onChange: (params: Partial<ProcessingParams>) => void
}

const percent = (v: number) => `${Math.round(v * 100)}%`

export default function WobbleTab({ params: p, onChange }: Props) {
  const t = useT()
  return (
    <div className="grid gap-4 px-3 pb-5 pt-4 text-ui narrow:px-0">
      <Range
        label={t.params.strength}
        value={p.strength}
        limits={PARAM_LIMITS.strength}
        text={p.strength.toFixed(1)}
        ends={t.params.strengthEnds}
        onChange={(strength) => onChange({ strength })}
      />
      <Range
        label={t.params.scale}
        value={p.scale}
        limits={PARAM_LIMITS.scale}
        text={String(p.scale)}
        ends={t.params.scaleEnds}
        onChange={(scale) => onChange({ scale })}
      />
      <Range
        label={t.params.blurRatio}
        value={p.blurRatio}
        limits={PARAM_LIMITS.blurRatio}
        text={p.blurRatio.toFixed(2)}
        ends={t.params.blurRatioEnds}
        onChange={(blurRatio) => onChange({ blurRatio })}
      />
      <Range
        label={t.params.fps}
        value={p.fps}
        limits={PARAM_LIMITS.fps}
        text={t.params.fpsValue(p.fps)}
        onChange={(fps) => onChange({ fps })}
      />
      <Range
        label={t.params.frameCount}
        value={p.frameCount}
        limits={PARAM_LIMITS.frameCount}
        text={t.params.frameCountValue(p.frameCount)}
        onChange={(frameCount) => onChange({ frameCount })}
      />
      <div>
        <p className="mb-1.5 text-ink">{t.params.style}</p>
        <Choice
          name="style"
          label={t.params.style}
          value={p.style}
          options={[
            { value: 'jitter', label: t.params.jitter },
            { value: 'smooth', label: t.params.smooth },
          ]}
          onChange={(style) => onChange({ style })}
        />
        {p.style === 'smooth' && p.frameCount < 6 && <p className="mt-1.5 text-sm">{t.params.smoothWarn}</p>}
      </div>
      <div>
        <Check label={t.params.lineOnly} checked={p.lineOnly} onChange={(lineOnly) => onChange({ lineOnly })} />
        <p className="text-sm">{t.params.lineOnlyHint}</p>
      </div>
      {p.lineOnly && (
        <Range
          label={t.params.lineSensitivity}
          value={p.lineSensitivity}
          limits={LINE_SENSITIVITY_LIMITS}
          text={percent(p.lineSensitivity)}
          ends={t.params.lineSensitivityEnds}
          onChange={(lineSensitivity) => onChange({ lineSensitivity })}
        />
      )}
    </div>
  )
}
