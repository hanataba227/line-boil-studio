import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import { initAnalytics } from './analytics'
import { LangContext, detectLang } from './i18n'

initAnalytics()

// C9: 오프라인·설치(PWA) — 배포 빌드에서만
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {})
  })
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <LangContext.Provider value={detectLang()}>
      <App />
    </LangContext.Provider>
  </React.StrictMode>,
)
