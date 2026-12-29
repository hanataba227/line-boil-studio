import { external, siteLinks } from '../links'
import { useT } from '../i18n'

/** 모든 페이지 아래의 링크 한 줄 */
export default function SiteFooter() {
  const t = useT()
  const to = siteLinks(t.lang)
  const items = [
    [to.github, t.footer.github],
    [to.licenses, t.footer.licenses],
    [to.privacy, t.footer.privacy],
    [to.sitemap, t.footer.sitemap],
  ]
  return (
    <footer className="mx-auto max-w-[75rem] px-8 pb-10 text-sm narrow:px-5">
      <nav aria-label={t.footer.menu} className="flex flex-wrap gap-x-6">
        {items.map(([href, label]) => (
          <a
            key={href}
            href={href}
            {...(external(href) && { target: '_blank', rel: 'noopener noreferrer' })}
            className="flex min-h-11 items-center underline decoration-line-strong underline-offset-4 hover:text-ink"
          >
            {label}
          </a>
        ))}
      </nav>
    </footer>
  )
}
