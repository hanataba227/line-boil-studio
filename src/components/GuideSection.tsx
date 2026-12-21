import { BookOpen, SlidersHorizontal, Palette, Code2, MessageSquarePlus, HelpCircle } from 'lucide-react'
import { PRESETS } from '../constants/presets'
import { useT } from '../i18n'
import { guideEn, guideKo } from '../i18n/guide'

const TH = 'px-3 py-2 font-semibold border-b border-gray-200'
const TD = 'px-3 py-2'

/** 메인 페이지 하단 사용법·FAQ 섹션 */
export default function GuideSection() {
  const basePath = import.meta.env.BASE_URL
  const g = useT().lang === 'en' ? guideEn : guideKo

  return (
    <section id="guide" aria-label={g.region} className="scroll-mt-14 border-t border-gray-200 bg-white">
      <div className="max-w-3xl mx-auto px-4 py-12 space-y-12">

        {/* 섹션 1: 앱 소개 */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <BookOpen className="w-5 h-5" style={{ color: '#6C63FF' }} />
            <h2 className="text-xl font-bold">{g.intro}</h2>
          </div>
          <div className="space-y-3 text-sm leading-relaxed text-gray-700">
            <p>{g.introText}</p>
          </div>

          {/* 예시 이미지 */}
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <div className="bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-500 border-b border-gray-200">
                {g.inputLabel}
              </div>
              <img
                src={`${basePath}example_input.jpg`}
                alt={g.inputAlt}
                className="w-full h-auto"
              />
            </div>
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <div className="bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-500 border-b border-gray-200">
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
            <SlidersHorizontal className="w-5 h-5" style={{ color: '#6C63FF' }} />
            <h2 className="text-xl font-bold">{g.paramsTitle}</h2>
          </div>
          <div className="overflow-x-auto border border-gray-200 rounded-lg">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-left">
                  {g.paramsHead.map((h, i) => (
                    <th key={h} className={`${TH}${i < 2 ? ' whitespace-nowrap' : ''}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="text-gray-700">
                {g.paramsRows.map(([name, range, desc, low, high], i) => (
                  <tr key={name} className={i < g.paramsRows.length - 1 ? 'border-b border-gray-100' : ''}>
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
            <Palette className="w-5 h-5" style={{ color: '#6C63FF' }} />
            <h2 className="text-xl font-bold">{g.presetsTitle}</h2>
          </div>
          <div className="overflow-x-auto border border-gray-200 rounded-lg">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-left">
                  {g.presetsHead.map((h) => (
                    <th key={h} className={TH}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="text-gray-700">
                {PRESETS.map(({ name, params: p }, i) => (
                  <tr key={name} className={i < PRESETS.length - 1 ? 'border-b border-gray-100' : ''}>
                    <td className={`${TD} font-medium`}>{name}</td>
                    <td className={TD}>{p.frameCount}</td>
                    <td className={TD}>{p.fps}</td>
                    <td className={TD}>{p.strength.toFixed(1)}</td>
                    <td className={TD}>{p.scale}</td>
                    <td className={TD}>{p.blurRatio.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 p-3 bg-gray-50 rounded-lg border border-gray-200 text-sm text-gray-600">
            <span className="font-medium" style={{ color: '#6C63FF' }}>Tip</span>{' '}
            {g.presetTip}
          </div>
        </section>

        {/* 섹션 4: 출력 설정 */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <Palette className="w-5 h-5" style={{ color: '#6C63FF' }} />
            <h2 className="text-xl font-bold">{g.tipsTitle}</h2>
          </div>
          <ul className="space-y-2 text-sm text-gray-600 list-disc pl-5">
            {g.tips.map(([title, desc]) => (
              <li key={title}>
                <span className="font-medium text-gray-800">{title}</span> — {desc}
              </li>
            ))}
          </ul>
        </section>

        {/* 섹션 5: FAQ */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <HelpCircle className="w-5 h-5" style={{ color: '#6C63FF' }} />
            <h2 className="text-xl font-bold">{g.faqTitle}</h2>
          </div>
          <div className="space-y-2">
            {g.faq.map(([q, a]) => (
              <details key={q} className="group border border-gray-200 rounded-lg px-4 py-3">
                <summary className="cursor-pointer text-sm font-medium text-gray-800 list-none flex justify-between">
                  {q}
                  <span className="text-gray-400 group-open:rotate-45 transition-transform">+</span>
                </summary>
                <p className="mt-2 text-sm text-gray-600 leading-relaxed">{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* 하단: GitHub + 건의함 */}
        <section className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-gray-200">
          <a
            href="https://github.com/hanataba227/line-boil-studio"
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 flex items-center gap-3 p-4 rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors"
          >
            <Code2 className="w-5 h-5 shrink-0" style={{ color: '#6C63FF' }} />
            <div>
              <div className="text-sm font-medium">GitHub</div>
              <div className="text-xs text-gray-500">{g.githubDesc}</div>
            </div>
          </a>
          <a
            href="https://forms.gle/KSacKqNWgkF7i1RVA"
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 flex items-center gap-3 p-4 rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors"
          >
            <MessageSquarePlus className="w-5 h-5 shrink-0" style={{ color: '#6C63FF' }} />
            <div>
              <div className="text-sm font-medium">{g.feedback}</div>
              <div className="text-xs text-gray-500">{g.feedbackDesc}</div>
            </div>
          </a>
        </section>
      </div>
    </section>
  )
}
