import type { ReactNode } from 'react'
import type { ImageFile, ProcessingParams } from '../../types'
import { LINE_SENSITIVITY_LIMITS, PARAM_LIMITS } from '../../constants/presets'
import { PLACES, findPurpose, fitPurpose, isPlace } from '../../constants/purposes'
import { useLineMap } from '../../hooks/useLineMap'
import { useT } from '../../i18n'
import { Button } from '../ui/Button'
import { Check } from '../ui/Check'
import { Choice } from '../ui/Choice'
import { Range } from '../ui/Range'

interface Props {
  params: ProcessingParams
  /** 화면에 보이는 그림 */
  image: ImageFile
  onChange: (params: Partial<ProcessingParams>) => void
  /** 떨지 않을 곳 */
  children?: ReactNode
}

const percent = (v: number) => `${Math.round(v * 100)}%`

export default function WobbleTab({ params: p, image, onChange, children }: Props) {
  const t = useT()
  const { lines } = useLineMap(image, p)
  const purpose = findPurpose(p)
  const fit = fitPurpose(p)
  const place = purpose === 'kakao' ? t.purpose.kakao : isPlace(purpose) ? PLACES[purpose].name : null
  const timed = place !== null && (fit.fps !== p.fps || fit.frameCount !== p.frameCount)
  const old = p.lineOnly && p.lineVer === 1
  const noLines = p.lineOnly && !old && lines?.image === image && lines.map.empty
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
      {/* 조금 달라지는 정도는 알리지 않는다 */}
      {fit.strength > p.strength * 1.1 && <p className="-mt-2 text-sm">{t.purpose.stronger}</p>}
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
      {timed && <p className="-mt-2 text-sm">{t.purpose.timed(place, fit.frameCount, fit.fps === p.fps ? undefined : fit.fps)}</p>}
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
        {p.style === 'smooth' && fit.frameCount < 6 && <p className="mt-1.5 text-sm">{t.params.smoothWarn}</p>}
      </div>
      <div>
        <Check label={t.params.lineOnly} checked={p.lineOnly} onChange={(lineOnly) => onChange({ lineOnly })} />
        <p className="text-sm">
          {old ? t.params.lineOldHint : t.params.lineOnlyHint}
          {p.lineOnly && (
            <>
              {' '}
              <Button look="link" className="-my-3" onClick={() => onChange({ lineVer: old ? 2 : 1 })}>
                {old ? t.params.lineToNew : t.params.lineToOld}
              </Button>
            </>
          )}
        </p>
      </div>
      {p.lineOnly && (
        <div>
          <Range
            label={t.params.lineSensitivity}
            value={p.lineSensitivity}
            limits={LINE_SENSITIVITY_LIMITS}
            text={percent(p.lineSensitivity)}
            ends={t.params.lineSensitivityEnds}
            onChange={(lineSensitivity) => onChange({ lineSensitivity })}
          />
          <p role="status" className="text-sm text-ink">
            {noLines && (p.lineSensitivity < LINE_SENSITIVITY_LIMITS.max ? t.params.noLines : t.params.noLinesAtAll)}
          </p>
        </div>
      )}
      {children}
    </div>
  )
}
