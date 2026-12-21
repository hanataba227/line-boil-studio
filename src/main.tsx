import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import { initAnalytics } from './analytics'
import { LangContext, detectLang } from './i18n'

initAnalytics()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <LangContext.Provider value={detectLang()}>
      <App />
    </LangContext.Provider>
  </React.StrictMode>,
)
