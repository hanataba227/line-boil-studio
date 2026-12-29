import { LANGS, type Lang } from '../langs'
import { useT } from '../i18n'

interface Props {
  /** 그 언어의 같은 페이지 주소 */
  href: (lang: Lang) => string
  className: string
}

/** 지금 언어를 뺀 나머지 언어로 가는 링크 */
export function LangLinks({ href, className }: Props) {
  const t = useT()
  return LANGS.filter((l) => l.id !== t.lang).map((l) => (
    <a key={l.id} href={href(l.id)} hrefLang={l.id} lang={l.id} title={l.title} className={className}>
      {l.name}
    </a>
  ))
}
