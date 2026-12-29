import { useState, type ReactNode } from 'react'
import { PRESETS } from '../constants/presets'
import { analyticsOn } from '../analytics'
import { useOfflineReady } from '../hooks/useOfflineReady'
import { useT } from '../i18n'
import { guideEn, guideKo } from '../i18n/guide'
import { Tabs } from './ui/Tabs'

const CELL = 'px-3 py-2 text-left align-top'
const SECTION = 'mx-auto w-[calc(100%-4rem)] max-w-[71rem] border-t border-line py-14 narrow:w-[calc(100%-2.5rem)] narrow:py-10'
const HEADING = 'mb-3 text-list font-semibold text-ink'

type GuideTab = 'tips' | 'settings' | 'keys'
const GUIDE_TABS = ['tips', 'settings', 'keys'] as const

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

/**
 * 자세한 사용법과 단축키. 길어지지 않게 묶음 하나만 보여 준다.
 * 보이지 않는 묶음도 문서에는 남겨 두어 검색과 "페이지에서 찾기"에 걸린다.
 */
export function Guide() {
  const t = useT()
  const g = t.lang === 'en' ? guideEn : guideKo
  const [tab, setTab] = useState<GuideTab>('tips')

  return (
    <section id="guide" aria-labelledby="guide-title" className={SECTION}>
      <h2 id="guide-title" className="mb-5 text-title font-semibold text-ink">
        {g.title}
      </h2>
      <Tabs<GuideTab>
        fit
        label={g.title}
        value={tab}
        tabs={GUIDE_TABS.map((value) => ({ value, label: g.tabs[value] }))}
        onChange={setTab}
      >
        {/* 숨길 때는 hidden 속성만 쓴다. grid 같은 클래스가 함께 있으면 숨겨지지 않는다 */}
        <div hidden={tab !== 'tips'}>
          <dl className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] gap-x-10 gap-y-6 pt-7">
            {g.tips.map(([title, desc]) => (
              <div key={title}>
                <dt className="mb-1 font-semibold text-ink">{title}</dt>
                <dd className="m-0 text-ui">{desc}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div hidden={tab !== 'settings'} className="pt-7">
          <h3 className={HEADING}>{g.paramsTitle}</h3>
          <Table label={g.paramsTitle} head={g.paramsHead} rows={g.paramsRows} />

          <h3 className={`${HEADING} mt-8`}>{g.presetsTitle}</h3>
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
                (p.lineOnly ? t.common.sep + t.params.lineOnlyShort : ''),
            ])}
          />
          <p className="mt-3 text-sm">{g.presetTip}</p>
        </div>

        <div hidden={tab !== 'keys'}>
          <div className="grid gap-x-16 gap-y-8 pt-7 wide:grid-cols-2">
            {g.keyGroups.map(([where, keys]) => (
              <div key={where}>
                <h3 className={HEADING}>{where}</h3>
                <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1.5 text-ui">
                  {keys.map(([key, what]) => (
                    <div key={key} className="contents">
                      <dt className="text-ink">{key}</dt>
                      <dd className="m-0">{what}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </div>
      </Tabs>
    </section>
  )
}

function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="border-b border-line">
      <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-4 text-list text-ink">
        {title}
        <span
          aria-hidden="true"
          className="chevron mr-3.5 h-2 w-2 shrink-0 -translate-y-0.5 rotate-45 border-b-2 border-r-2 border-line-strong"
        />
      </summary>
      <p className="mb-5 max-w-[60ch]">{children}</p>
    </details>
  )
}

/** 페이지 맨 아래의 자주 묻는 질문 */
export function Faq() {
  const t = useT()
  const g = t.lang === 'en' ? guideEn : guideKo
  const offline = useOfflineReady()

  return (
    <section
      id="faq"
      aria-labelledby="faq-title"
      className={`${SECTION} grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-10 narrow:grid-cols-[minmax(0,1fr)] narrow:gap-4`}
    >
      <h2 id="faq-title" className="text-title font-semibold text-ink">
        {g.faqTitle}
      </h2>
      <div>
        {g.faq.map(([q, a], i) => (
          <Fold key={q} title={q}>
            {a}
            {i === 0 && offline && ` ${g.offline}`}
            {i === 0 && analyticsOn && ` ${g.stats}`}
          </Fold>
        ))}
      </div>
    </section>
  )
}
