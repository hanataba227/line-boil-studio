import type { ReactNode } from 'react'
import { PRESETS } from '../constants/presets'
import { analyticsOn } from '../analytics'
import { useOfflineReady } from '../hooks/useOfflineReady'
import { useT } from '../i18n'
import { guideEn, guideKo } from '../i18n/guide'

const CELL = 'px-3 py-2 text-left align-top'

function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group/fold border-b border-line">
      <Summary>{title}</Summary>
      <p className="mb-5 max-w-[60ch]">{children}</p>
    </details>
  )
}

/** 접는 줄. 오른쪽 화살표가 열림을 알려 준다 */
export function Summary({ children, className = 'min-h-14 text-list' }: { children: ReactNode; className?: string }) {
  return (
    <summary className={`flex cursor-pointer items-center justify-between gap-4 text-ink ${className}`}>
      {children}
      <span
        aria-hidden="true"
        className="chevron mr-3.5 h-2 w-2 shrink-0 -translate-y-0.5 rotate-45 border-b-2 border-r-2 border-line-strong"
      />
    </summary>
  )
}

function Table({ label, head, rows }: { label: string; head: string[]; rows: string[][] }) {
  return (
    // 좁은 화면에서는 표만 옆으로 민다 (키보드로도 밀 수 있게 포커스를 받는다)
    <div role="region" aria-label={label} tabIndex={0} className="overflow-x-auto rounded border border-line">
      <table className="w-full min-w-[40rem] text-sm [overflow-wrap:break-word]">
        <thead>
          <tr className="bg-surface text-ink">
            {head.map((h) => (
              <th key={h} scope="col" className={`${CELL} font-semibold`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([first, ...rest]) => (
            <tr key={first} className="border-t border-line">
              <th scope="row" className={`${CELL} font-normal text-ink`}>
                {first}
              </th>
              {rest.map((v, i) => (
                <td key={i} className={CELL}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

interface Props {
  /** "자세한 사용법과 단축키"를 펼쳤는가 */
  open: boolean
  onOpen: (open: boolean) => void
}

/** 화면 아래의 질문 3개와 접어 둔 자세한 사용법 */
export default function GuideSection({ open, onOpen }: Props) {
  const t = useT()
  const g = t.lang === 'en' ? guideEn : guideKo
  const offline = useOfflineReady()
  const heading = 'mb-3 mt-8 text-list font-semibold text-ink'

  return (
    <section
      id="guide"
      aria-labelledby="guide-title"
      className="mx-auto grid w-[calc(100%-4rem)] max-w-[71rem] grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-10 border-t border-line py-14 narrow:w-[calc(100%-2.5rem)] narrow:grid-cols-[minmax(0,1fr)] narrow:gap-4 narrow:py-10"
    >
      <h2 id="guide-title" className="text-title font-semibold text-ink">
        {g.title}
      </h2>
      <div>
        {g.quick.map(([q, a], i) => (
          <Fold key={q} title={q}>
            {a}
            {i === 0 && offline && ` ${g.offline}`}
            {i === 0 && analyticsOn && ` ${g.stats}`}
          </Fold>
        ))}
        <details
          open={open}
          onToggle={(e) => {
            // 안쪽 질문의 toggle은 올라오지 않지만, 구조가 바뀌어도 안전하게
            if (e.target === e.currentTarget) onOpen(e.currentTarget.open)
          }}
          className="border-b border-line"
        >
          <Summary>{g.more}</Summary>
          <div className="pb-8">
            <h3 className={heading.replace('mt-8', 'mt-2')}>{g.paramsTitle}</h3>
            <Table label={g.paramsTitle} head={g.paramsHead} rows={g.paramsRows} />

            <h3 className={heading}>{g.presetsTitle}</h3>
            <Table
              label={g.presetsTitle}
              head={g.presetsHead}
              rows={PRESETS.map(({ id, params: p }) => [
                t.presets[id].name,
                t.presets[id].desc,
                p.strength.toFixed(1),
                String(p.scale),
                p.blurRatio.toFixed(2),
                String(p.fps),
                String(p.frameCount),
                (p.style === 'smooth' ? t.params.smooth : t.params.jitter) +
                  (p.lineOnly ? t.common.dot + t.params.lineOnlyShort : ''),
              ])}
            />
            <p className="mt-3 text-sm">{g.presetTip}</p>

            <h3 className={heading}>{g.tipsTitle}</h3>
            <dl className="grid gap-4">
              {g.tips.map(([title, desc]) => (
                <div key={title}>
                  <dt className="text-ink">{title}</dt>
                  <dd className="m-0 text-ui">{desc}</dd>
                </div>
              ))}
            </dl>

            <h3 className={heading}>{g.keysTitle}</h3>
            <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1.5 text-ui">
              {g.keys.map(([key, what]) => (
                <div key={key} className="contents">
                  <dt className="text-ink">{key}</dt>
                  <dd className="m-0">{what}</dd>
                </div>
              ))}
            </dl>

            <h3 className={heading}>{g.faqTitle}</h3>
            <div className="border-t border-line">
              {g.faq.map(([q, a]) => (
                <Fold key={q} title={q}>
                  {a}
                </Fold>
              ))}
            </div>
          </div>
        </details>
      </div>
    </section>
  )
}
