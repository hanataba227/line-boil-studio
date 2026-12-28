import type { ReactNode } from 'react'
import type { ImageFile, OutputFormat, OutputScale, ProcessingParams } from '../../types'
import { PADDING_LIMITS } from '../../constants/presets'
import { CANVAS_RATIOS } from '../../engine/canvas'
import { estimateMemory, outputDims, sheetDims } from '../../engine/encoder'
import { supportsMp4 } from '../../engine/mp4-dims'
import { useT } from '../../i18n'
import { Check } from '../ui/Check'
import { Choice } from '../ui/Choice'
import { Range } from '../ui/Range'

const SCALES: OutputScale[] = [1, 0.75, 0.5, 0.25, 'print300']

/** 기기 메모리의 1/4 또는 300MB */
function memoryLimitMB(): number {
  const gb = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  return gb ? Math.min(300, gb * 256) : 300
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <p className="text-ink">{title}</p>
      {children}
    </div>
  )
}

const Note = ({ children, warn }: { children: ReactNode; warn?: boolean }) => (
  <p role={warn ? 'status' : undefined} className="text-sm">
    {children}
  </p>
)

interface Props {
  params: ProcessingParams
  /** 사용자의 그림. 크기와 메모리 안내는 그림이 있을 때만 나온다 */
  image: ImageFile | null
  onChange: (params: Partial<ProcessingParams>) => void
}

export default function FileTab({ params: p, image, onChange }: Props) {
  const t = useT()
  const formats: OutputFormat[] = ['GIF', 'APNG', ...(supportsMp4() ? (['MP4'] as const) : []), 'PNG_SEQ', 'SPRITE']
  const framed = p.canvasRatio !== 'original'
  const crop = framed && p.canvasFit === 'crop'
  const sns = framed && p.canvasSize === 'sns'
  const sprite = p.outputFormat === 'SPRITE'

  const out = image && outputDims(image, p)
  const sheet = image && sprite ? sheetDims(image, p) : null
  const memMB = image ? Math.round(estimateMemory(image, p) / 1048576) : 0
  // 조금 확대되는 정도는 눈에 띄지 않는다
  const enlarged = sns && out && out.factor > 1.1 ? out.factor : null

  return (
    <div className="grid gap-5 px-3 pb-5 pt-4 text-ui narrow:px-0">
      <Group title={t.output.format}>
        <Choice
          name="outputFormat"
          label={t.output.format}
          value={p.outputFormat}
          options={formats.map((f) => ({ value: f, label: t.output.formatLabel(f) }))}
          onChange={(outputFormat) => onChange({ outputFormat })}
        />
        <Note>{t.output.formatHints[p.outputFormat]}</Note>
        {p.outputFormat === 'APNG' && (
          <Check label={t.output.apngCompact} checked={p.apngCompact} onChange={(apngCompact) => onChange({ apngCompact })} />
        )}
        {sprite && (
          <Choice
            name="spriteLayout"
            label={t.output.spriteLayout}
            value={p.spriteLayout}
            options={[
              { value: 'grid', label: t.output.spriteGrid },
              { value: 'row', label: t.output.spriteRow },
            ]}
            onChange={(spriteLayout) => onChange({ spriteLayout })}
          />
        )}
        {sheet && (
          <Note>
            {sheet.tooBig
              ? t.output.spriteTooBig(sheet.width, sheet.height)
              : t.output.sheetInfo(sheet.cols, sheet.rows, sheet.width, sheet.height)}
          </Note>
        )}
      </Group>

      <Group title={t.output.ratio}>
        <Choice
          name="canvasRatio"
          label={t.output.ratio}
          value={p.canvasRatio}
          options={CANVAS_RATIOS.map((r) => ({ value: r, label: r === 'original' ? t.common.original : r }))}
          onChange={(canvasRatio) => onChange({ canvasRatio })}
          // 여섯 칸이 한 줄에, 아주 좁은 화면에서는 세 칸씩 두 줄에 들어가게
          className="tiny:grid tiny:grid-cols-3 [&_span]:px-2"
        />
        {framed && (
          <>
            <Choice
              name="canvasFit"
              label={t.output.fit}
              value={p.canvasFit}
              options={[
                { value: 'pad', label: t.output.pad },
                { value: 'crop', label: t.output.crop },
              ]}
              onChange={(canvasFit) => onChange({ canvasFit })}
            />
            <Note>{crop ? t.output.cropHint : t.output.padHint}</Note>
          </>
        )}
      </Group>

      <Group title={t.output.size}>
        {image && <Note>{t.output.source(image.name, t.common.size(image.width, image.height), image.dpi)}</Note>}
        {framed && (
          <Choice
            name="canvasSize"
            label={t.output.sizeKind}
            value={p.canvasSize}
            options={[
              { value: 'sns', label: t.output.sizeSns },
              { value: 'image', label: t.output.sizeImage },
            ]}
            onChange={(canvasSize) => onChange({ canvasSize })}
          />
        )}
        {!sns && (
          <select
            aria-label={t.output.size}
            value={String(p.outputScale)}
            onChange={(e) => {
              const v = e.target.value
              onChange({ outputScale: v === 'print300' ? 'print300' : (Number(v) as OutputScale) })
            }}
            className="min-h-11 w-full cursor-pointer rounded border border-line-strong bg-bg px-3 text-ink"
          >
            {SCALES.map((s) => (
              <option key={s} value={String(s)} disabled={s === 'print300' && !image?.dpi}>
                {s === 1 ? t.output.sizeOriginal : s === 'print300' ? t.output.sizePrint : `${s * 100}%`}
                {s === 'print300' && !image?.dpi ? t.output.noDpi : ''}
              </option>
            ))}
          </select>
        )}
        {out && <Note>{t.output.result(t.common.size(out.fullW, out.fullH))}</Note>}
        {enlarged && <Note warn>{t.output.enlargedWarn(enlarged)}</Note>}
        {memMB > memoryLimitMB() && <Note warn>{t.output.memWarn(memMB)}</Note>}
      </Group>

      <Group title={t.output.background}>
        <Choice
          name="background"
          label={t.output.background}
          value={p.background}
          options={[
            { value: 'white', label: t.common.white },
            { value: 'transparent', label: t.common.transparent },
            { value: 'color', label: t.output.backgroundCustom },
          ]}
          onChange={(background) => onChange({ background })}
        />
        {p.background === 'color' && (
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-ink">
            <input
              type="color"
              value={p.backgroundColor}
              onChange={(e) => onChange({ backgroundColor: e.target.value })}
              className="h-9 w-14 cursor-pointer border-0 bg-transparent p-0"
            />
            {t.output.backgroundPick}
          </label>
        )}
        {p.background === 'transparent' && p.outputFormat === 'GIF' && <Note warn>{t.output.gifTransparentWarn}</Note>}
        {p.background === 'transparent' && p.outputFormat === 'MP4' && <Note warn>{t.output.mp4TransparentWarn}</Note>}
      </Group>

      <Range
        label={t.output.padding}
        value={p.padding}
        limits={PADDING_LIMITS}
        text={`${p.padding}px`}
        hint={crop ? t.output.paddingCropHint : t.output.paddingHint}
        disabled={crop}
        onChange={(padding) => onChange({ padding })}
      />
    </div>
  )
}
