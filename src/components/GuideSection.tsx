import { BookOpen, SlidersHorizontal, Palette, Code2, MessageSquarePlus, HelpCircle } from 'lucide-react'
import { PRESETS } from '../constants/presets'
import { useT } from '../i18n'
import { guideEn, guideKo } from '../i18n/guide'

const TH = 'px-3 py-2 font-semibold border-b border-line'
const TD = 'px-3 py-2'

/** 메인 페이지 하단 사용법·FAQ 섹션 */
export default function GuideSection() {
  const basePath = import.meta.env.BASE_URL
  const t = useT()
  const g = t.lang === 'en' ? guideEn : guideKo

  return (
    <section id="guide" aria-label={g.region} className="scroll-mt-14 border-t border-line bg-surface">
      <div className="max-w-3xl mx-auto px-4 py-12 space-y-12">

        {/* 섹션 1: 앱 소개 */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <BookOpen className="w-5 h-5 text-brand" />
            <h2 className="text-xl font-bold">{g.intro}</h2>
          </div>
          <div className="space-y-3 text-sm leading-relaxed text-ink-secondary">
            <p>{g.introText}</p>
          </div>

          {/* 예시 이미지 */}
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="border border-line rounded-lg overflow-hidden">
              <div className="bg-surface-sunken px-3 py-1.5 text-xs font-medium text-ink-muted border-b border-line">
                {g.inputLabel}
              </div>
              <img
                src={`${basePath}example_input.jpg`}
                alt={g.inputAlt}
                className="w-full h-auto"
              />
            </div>
            <div className="border border-line rounded-lg overflow-hidden">
              <div className="bg-surface-sunken px-3 py-1.5 text-xs font-medium text-ink-muted border-b border-line">
                {g.outputLabel}
              </div>
              <img
                src={`${basePath}example_output.gif`}
                alt={g.outputAlt}
                className="w-full h-auto"
              />
            </div>
          </div>
        </section>

        {/* 섹션 2: 파라미터 설명 */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <SlidersHorizontal className="w-5 h-5 text-brand" />
            <h2 className="text-xl font-bold">{g.paramsTitle}</h2>
          </div>
          <div className="overflow-x-auto border border-line rounded-lg">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-surface-sunken text-left">
                  {g.paramsHead.map((h, i) => (
                    <th key={h} className={`${TH}${i < 2 ? ' whitespace-nowrap' : ''}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="text-ink-secondary">
                {g.paramsRows.map(([name, range, desc, low, high], i) => (
                  <tr key={name} className={i < g.paramsRows.length - 1 ? 'border-b border-line-subtle' : ''}>
                    <td className={`${TD} font-medium whitespace-nowrap`}>{name}</td>
                    <td className={`${TD} whitespace-nowrap`}>{range}</td>
                    <td className={TD}>{desc}</td>
                    <td className={TD}>{low}</td>
                    <td className={TD}>{high}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 섹션 3: 프리셋 기본값 */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <Palette className="w-5 h-5 text-brand" />
            <h2 className="text-xl font-bold">{g.presetsTitle}</h2>
          </div>
          <div className="overflow-x-auto border border-line rounded-lg">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-surface-sunken text-left">
                  {g.presetsHead.map((h) => (
                    <th key={h} className={TH}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="text-ink-secondary">
                {PRESETS.map(({ id, params: p }, i) => (
                  <tr key={id} className={i < PRESETS.length - 1 ? 'border-b border-line-subtle' : ''}>
                    <td className={`${TD} font-medium whitespace-nowrap`}>{t.presets[id].name}</td>
                    <td className={TD}>{t.presets[id].desc}</td>
                    <td className={TD}>{p.frameCount}</td>
                    <td className={TD}>{p.fps}</td>
                    <td className={TD}>{p.strength.toFixed(1)}</td>
                    <td className={TD}>{p.scale}</td>
                    <td className={TD}>{p.blurRatio.toFixed(2)}</td>
                    <td className={`${TD} whitespace-nowrap`}>
                      {(p.style === 'smooth' ? t.params.smooth : t.params.jitter) + (p.lineOnly ? t.sidebar.lineOnlySuffix : '')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 p-3 bg-surface-sunken rounded-lg border border-line text-sm text-ink-secondary">
            <span className="font-medium text-brand">Tip</span>{' '}
            {g.presetTip}
          </div>
        </section>

        {/* 섹션 4: 출력 설정 */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <Palette className="w-5 h-5 text-brand" />
            <h2 className="text-xl font-bold">{g.tipsTitle}</h2>
          </div>
          <ul className="space-y-2 text-sm text-ink-secondary list-disc pl-5">
            {g.tips.map(([title, desc]) => (
              <li key={title}>
                <span className="font-medium text-ink-strong">{title}</span> — {desc}
              </li>
            ))}
          </ul>
        </section>

        {/* 섹션 5: FAQ */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <HelpCircle className="w-5 h-5 text-brand" />
            <h2 className="text-xl font-bold">{g.faqTitle}</h2>
          </div>
          <div className="space-y-2">
            {g.faq.map(([q, a]) => (
              <details key={q} className="group border border-line rounded-lg px-4 py-3">
                <summary className="cursor-pointer text-sm font-medium text-ink-strong list-none flex justify-between">
                  {q}
                  <span className="text-ink-subtle group-open:rotate-45 transition-transform">+</span>
                </summary>
                <p className="mt-2 text-sm text-ink-secondary leading-relaxed">{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* 하단: GitHub + 건의함 */}
        <section className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-line">
          <a
            href="https://github.com/hanataba227/line-boil-studio"
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 flex items-center gap-3 p-4 rounded-lg border border-line hover:bg-surface-sunken transition-colors"
          >
            <Code2 className="w-5 h-5 shrink-0 text-brand" />
            <div>
              <div className="text-sm font-medium">GitHub</div>
              <div className="text-xs text-ink-muted">{g.githubDesc}</div>
            </div>
          </a>
          <a
            href="https://forms.gle/KSacKqNWgkF7i1RVA"
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 flex items-center gap-3 p-4 rounded-lg border border-line hover:bg-surface-sunken transition-colors"
          >
            <MessageSquarePlus className="w-5 h-5 shrink-0 text-brand" />
            <div>
              <div className="text-sm font-medium">{g.feedback}</div>
              <div className="text-xs text-ink-muted">{g.feedbackDesc}</div>
            </div>
          </a>
        </section>
      </div>
    </section>
  )
}
