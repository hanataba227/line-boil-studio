import { createContext, useContext } from 'react'
import { ko, type Messages } from './ko'
import { en } from './en'
import { ja } from './ja'
import { LANGS, type Lang } from '../langs'

const DICTS: Record<Lang, Messages> = { ko, en, ja }

/** 페이지 언어는 각 HTML 엔트리의 <html lang>으로 정한다 (/ → ko, /en/ → en, /jp/ → ja) */
export function detectLang(): Lang {
  const lang = typeof document === 'undefined' ? '' : document.documentElement.lang
  return LANGS.find((l) => l.id === lang)?.id ?? 'ko'
}

export const LangContext = createContext<Lang>('ko')

export function messages(lang: Lang): Messages {
  return DICTS[lang]
}

export function useT(): Messages {
  return messages(useContext(LangContext))
}

export type { Lang, Messages }
