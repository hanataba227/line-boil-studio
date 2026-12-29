import React from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'
import { initAnalytics } from './analytics'
import { LangContext, detectLang } from './i18n'
import Page, { type PageId } from './pages/Page'

/** 안내 페이지의 시작점. 어느 페이지인지는 각 HTML의 <html data-page>로 정한다 */
initAnalytics()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <LangContext.Provider value={detectLang()}>
      <Page id={(document.documentElement.dataset.page ?? 'not-found') as PageId} />
    </LangContext.Provider>
  </React.StrictMode>,
)
