import type { ImageFile, ProcessingParams } from '../types'
import { canvasFill, canvasLayout } from '../engine/canvas'
import { useT } from '../i18n'
import { cx } from '../utils/cx'

/** 떨리는 그림 위에 겹쳐 보여 주는 원본. 비율·여백을 바꿨어도 그림이 놓인 자리가 같다 */
export function Original({ image, params }: { image: ImageFile; params: ProcessingParams }) {
  const t = useT()
  const l = canvasLayout(image.width, image.height, params)
  const fill = canvasFill(params)
  return (
    <span
      className={cx('pointer-events-none absolute inset-0 overflow-hidden rounded-art', !fill && 'checker')}
      style={fill ? { background: fill } : undefined}
    >
      <img
        src={image.dataUrl}
        alt={t.stage.compareAlt}
        draggable={false}
        className="absolute max-w-none"
        style={{
          left: `${(l.x / l.boxW) * 100}%`,
          top: `${(l.y / l.boxH) * 100}%`,
          width: `${(image.width / l.boxW) * 100}%`,
          height: `${(image.height / l.boxH) * 100}%`,
        }}
      />
      <span className="absolute left-3 top-3 rounded-md bg-deep px-2.5 py-2 text-sm leading-none text-ink">
        {t.common.original}
      </span>
    </span>
  )
}
