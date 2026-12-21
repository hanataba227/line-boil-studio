import { createContext, useContext } from 'react'
import { ko, type Messages } from './ko'
import { en } from './en'

export type Lang = 'ko' | 'en'

/** 페이지 언어는 각 HTML 엔트리의 <html lang>으로 정한다 (/ → ko, /en/ → en) */
export function detectLang(): Lang {
  return typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'ko'
}

export const LangContext = createContext<Lang>('ko')

export function messages(lang: Lang): Messages {
  return lang === 'en' ? en : ko
}

export function useT(): Messages {
  return messages(useContext(LangContext))
}

export type { Messages }
