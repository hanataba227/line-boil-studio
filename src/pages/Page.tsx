import type { ReactNode } from 'react'
import { analyticsOn } from '../analytics'
import software from '../assets/licenses.json'
import { LangLinks } from '../components/LangLinks'
import SiteFooter from '../components/SiteFooter'
import { useT } from '../i18n'
import { pages, type LinkKey, type Paragraph, type Section } from '../i18n/pages'
import { LANGS } from '../langs'
import { external, siteLinks } from '../links'

export type PageId = 'privacy' | 'licenses' | 'sitemap' | 'not-found'

const LINK = 'underline decoration-line-strong underline-offset-4 hover:text-ink'
const NAV_LINK = 'flex min-h-11 items-center hover:text-ink'
const H2 = 'mb-2 mt-9 text-list font-semibold text-ink'
const CELL = 'px-3 py-2 text-left align-top'

/** 안내 페이지: 개인정보 처리방침, 라이선스, 사이트맵, 없는 주소 */
export default function Page({ id }: { id: PageId }) {
  const t = useT()
  const c = pages[t.lang]
  const to = siteLinks(t.lang)

  const Anchor = ({ to: key, children }: { to: LinkKey; children: ReactNode }) => (
    <a href={to[key]} {...(external(to[key]) && { target: '_blank', rel: 'noopener noreferrer' })} className={LINK}>
      {children}
    </a>
  )
  const text = (parts: Paragraph) =>
    parts.map((part, i) =>
      typeof part === 'string' ? (
        part
      ) : (
        <Anchor key={i} to={part[1]}>
          {part[0]}
        </Anchor>
      ),
    )
  const sections = (list: Section[]) =>
    list.map(({ title, body }) => (
      <section key={title}>
        <h2 className={H2}>{title}</h2>
        {body.map((p, i) => (
          <p key={i} className="mt-2">
            {text(p)}
          </p>
        ))}
      </section>
    ))

  return (
    <>
      <header className="mx-auto flex min-h-[4.5rem] max-w-[75rem] flex-wrap items-center justify-between gap-x-4 px-8 narrow:px-5 low:min-h-14">
        <a href={to.home} className={`${NAV_LINK} text-list font-semibold text-ink`}>
          {t.header.name}
        </a>
        <nav aria-label={t.header.menu} className="flex flex-wrap gap-x-7 text-ui narrow:gap-x-4">
          <a href={to.guide} className={NAV_LINK}>
            {t.header.guide}
          </a>
          <a href={to.faq} className={`${NAV_LINK} phone:hidden`}>
            {t.header.faq}
          </a>
          {id !== 'not-found' && (
            <LangLinks href={(lang) => siteLinks(lang)[id]} className={NAV_LINK} />
          )}
        </nav>
      </header>

      <main className="mx-auto min-h-[calc(100vh-10rem)] max-w-[75rem] px-8 pb-16 pt-6 narrow:px-5">
        <div className="max-w-[44rem]">
          {id === 'privacy' && (
            <>
              <h1 className="text-hero font-semibold text-ink narrow:text-title">{c.privacy.title}</h1>
              <p className="mt-2 text-sm">{c.privacy.date}</p>
              <p className="mt-6">{c.privacy.lead}</p>
              {sections(c.privacy.sections)}
              {sections([{ title: c.privacy.statsTitle, body: analyticsOn ? c.privacy.statsOn : c.privacy.statsOff }])}
              {sections(c.privacy.more)}
            </>
          )}

          {id === 'licenses' && (
            <>
              <h1 className="text-hero font-semibold text-ink narrow:text-title">{c.licenses.title}</h1>
              {sections(c.licenses.sections)}
              <section>
                <h2 className={H2}>{c.licenses.softwareTitle}</h2>
                <div className="mt-3 overflow-x-auto rounded border border-line">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-surface text-ink">
                        {c.licenses.softwareHead.map((h) => (
                          <th key={h} scope="col" className={`${CELL} font-semibold`}>
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {software.map(({ name, version, license }) => (
                        <tr key={name} className="border-t border-line">
                          <th scope="row" className={`${CELL} font-normal text-ink`}>
                            {name}
                          </th>
                          <td className={CELL}>{version}</td>
                          <td className={CELL}>{license}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-3">{text(c.licenses.softwareNote)}</p>
              </section>
              {sections([{ title: c.licenses.fontsTitle, body: [c.licenses.fonts] }])}
            </>
          )}

          {id === 'sitemap' && (
            <>
              <h1 className="text-hero font-semibold text-ink narrow:text-title">{c.sitemap.title}</h1>
              {c.sitemap.groups.map(({ title, links }, i, all) => (
                <section key={title}>
                  <h2 className={H2}>{title}</h2>
                  <ul>
                    {i === all.length - 1 &&
                      LANGS.filter((l) => l.id !== t.lang).map((l) => (
                        <li key={l.id} className="flex min-h-11 items-center">
                          <a href={siteLinks(l.id).home} hrefLang={l.id} lang={l.id} className={LINK}>
                            {l.name}
                          </a>
                        </li>
                      ))}
                    {links.map(([label, key]) => (
                      <li key={key} className="flex min-h-11 items-center">
                        <Anchor to={key}>{label}</Anchor>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </>
          )}

          {/* 어느 언어로 들어왔는지 알 수 없어 모든 언어로 적는다 */}
          {id === 'not-found' &&
            LANGS.map(({ id: lang }, i) => {
              const n = pages[lang].notFound
              const Title = i === 0 ? 'h1' : 'h2'
              return (
                <section key={lang} lang={lang} className={i === 0 ? '' : 'mt-12'}>
                  <Title className="text-title font-semibold text-ink">{n.title}</Title>
                  <p className="mt-2">{n.body}</p>
                  <p className="mt-2 flex min-h-11 items-center">
                    <a href={siteLinks(lang).home} className={LINK}>
                      {n.home}
                    </a>
                  </p>
                </section>
              )
            })}
        </div>
      </main>

      <SiteFooter />
    </>
  )
}
