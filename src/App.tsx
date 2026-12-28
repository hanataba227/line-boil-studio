import { Suspense, lazy, useCallback, useMemo, useReducer, useEffect, useRef, useState } from 'react'
import type { ImageFile, ProcessingParams, PresetId, StrengthLevel } from './types'
import { exportAnimation, revokeResult, sheetDims, SPRITE_TOO_BIG } from './engine/encoder'
import { isAbortError } from './engine/frame-client'
import { MP4_UNSUPPORTED, supportsMp4 } from './engine/mp4-dims'
import { downloadBlob } from './utils/download'
import { initState, reducer } from './state/reducer'
import { loadCustomPresets } from './state/presets'
import {
  cellParams,
  cellTag,
  initialVariations,
  variationReducer,
  type VariationCount,
  type VariationMode,
} from './state/variations'
import { useVariationFrames } from './hooks/useVariationFrames'
import VariationGrid from './components/VariationGrid'

const BatchPanel = lazy(() => import('./components/BatchPanel'))
import { initialSettings, saveSettings, shareUrl } from './state/persist'
import { randomSeed } from './engine/rng'
import { track } from './analytics'
import ImageUploader from './components/ImageUploader'
import ParameterSliders from './components/ParameterSliders'
import PreviewPane from './components/PreviewPane'
import OutputControls from './components/OutputControls'
import Sidebar from './components/Sidebar'
import GuideSection from './components/GuideSection'
import { useT } from './i18n'

function scrollToGuide() {
  document.getElementById('guide')?.scrollIntoView({ behavior: 'smooth' })
}

// ─── App Component ────────────────────────────────────────────────────────────

export default function App() {
  const t = useT()
  // 초기화 함수는 순수해야 한다 (StrictMode에서 두 번 호출됨) — 주소 정리는 effect에서
  const [state, dispatch] = useReducer(reducer, undefined, () =>
    initState(initialSettings(window.location.hash, randomSeed())),
  )

  // MP4를 지원하지 않는 브라우저에서 MP4 설정이 넘어오면 GIF로
  useEffect(() => {
    if (state.params.outputFormat === 'MP4' && !supportsMp4()) {
      dispatch({ type: 'SET_PARAMS', payload: { outputFormat: 'GIF' } })
    }
  }, [state.params.outputFormat])

  // 공유 링크(#v=1&...)로 들어왔으면 적용 후 주소창을 깨끗하게
  useEffect(() => {
    if (window.location.hash.startsWith('#v=')) {
      history.replaceState(null, '', window.location.pathname + window.location.search)
    }
  }, [])
  const abortRef = useRef<AbortController | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [playing, setPlaying] = useState(true)
  const togglePlay = useCallback(() => setPlaying((p) => !p), [])

  const showToast = useCallback((msg: string) => setToast(msg), [])
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), 2500)
    return () => clearTimeout(id)
  }, [toast])

  // C2: 설정이 바뀔 때마다 저장 → 새로고침해도 유지
  useEffect(() => {
    saveSettings({ params: state.params, seed: state.seed })
  }, [state.params, state.seed])

  // 결과가 교체/삭제되면 이전 objectUrl 해제
  useEffect(() => {
    const r = state.gifResult
    return () => {
      if (r) revokeResult(r)
    }
  }, [state.gifResult])

  // 언마운트 시 진행 중 작업 취소
  useEffect(() => () => abortRef.current?.abort(), [])

  // 예전 사용법 주소(#/guide)로 들어오면 하단 사용법으로 이동
  useEffect(() => {
    const check = () => {
      if (window.location.hash.startsWith('#/guide') || window.location.hash === '#guide') {
        history.replaceState(null, '', window.location.pathname + window.location.search)
        requestAnimationFrame(scrollToGuide)
      }
    }
    check()
    window.addEventListener('hashchange', check)
    return () => window.removeEventListener('hashchange', check)
  }, [])

  const handleImageUpload = useCallback((imageFile: ImageFile) => {
    abortRef.current?.abort()
    dispatch({ type: 'SET_IMAGE', payload: imageFile })
  }, [])

  const handleParamsChange = useCallback((params: Partial<ProcessingParams>) => {
    dispatch({ type: 'SET_PARAMS', payload: params })
  }, [])

  const handlePresetSelect = useCallback((preset: PresetId, level?: StrengthLevel) => {
    dispatch({ type: 'SET_PRESET', payload: preset, level })
  }, [])
  const handleModernize = useCallback(() => dispatch({ type: 'MODERNIZE' }), [])

  const handleReroll = useCallback(() => dispatch({ type: 'REROLL' }), [])
  const handleReset = useCallback(() => dispatch({ type: 'RESET' }), [])

  // C1: 현재 설정 + 시드를 담은 링크 복사
  const handleCopyLink = useCallback(async () => {
    const url = shareUrl({ params: state.params, seed: state.seed })
    try {
      await navigator.clipboard.writeText(url)
      showToast(t.app.linkCopied)
      track('share-link')
    } catch {
      window.prompt(t.app.copyPrompt, url)
    }
  }, [state.params, state.seed, showToast, t])

  const handleGenerate = useCallback(async () => {
    if (!state.imageFile) {
      dispatch({ type: 'SET_ERROR', payload: t.app.needImage })
      return
    }
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    dispatch({ type: 'START' })

    let lastPct = -1
    try {
      const result = await exportAnimation(state.imageFile, state.params, state.seed, {
        signal: ctrl.signal,
        onProgress: (p) => {
          const pct = Math.round(p * 100)
          if (pct !== lastPct) {
            lastPct = pct
            dispatch({ type: 'PROGRESS', payload: p })
          }
        },
      })
      if (ctrl.signal.aborted) {
        revokeResult(result)
        return
      }
      dispatch({ type: 'DONE', payload: result })
      track(`generate-${state.params.outputFormat}`)
    } catch (err) {
      if (isAbortError(err)) return
      dispatch({ type: 'STOP' })
      const raw = err instanceof Error ? err.message : t.app.genericError
      let message = raw === MP4_UNSUPPORTED ? t.app.mp4Unsupported : raw
      if (raw === SPRITE_TOO_BIG) {
        const s = sheetDims(state.imageFile, state.params)
        message = t.output.spriteTooBig(s.width, s.height)
      }
      dispatch({ type: 'SET_ERROR', payload: message })
    }
  }, [state.imageFile, state.params, state.seed, t])

  // 여러 장 한꺼번에 — 패널이 열려 있는 동안 메인 화면은 막는다
  const [batchOpen, setBatchOpen] = useState(false)
  const openBatch = useCallback(() => {
    setBatchOpen(true)
    track('batch-open')
  }, [])
  const batchSummary = useMemo(() => {
    const p = state.params
    const preset = state.activePreset
      ? t.presets[state.activePreset].name + (state.activeLevel ? ` (${t.sidebar.level} ${t.sidebar.levels[state.activeLevel]})` : '')
      : t.sidebar.custom
    const scale =
      p.outputScale === 1 ? t.output.sizeOriginal : p.outputScale === 'print300' ? t.output.sizePrint : `${p.outputScale * 100}%`
    const size =
      p.canvasRatio === 'original' ? scale : `${p.canvasRatio} ${p.canvasSize === 'sns' ? t.output.canvasSizeSns : scale}`
    return t.batch.summary(preset, t.output.formatLabel(p.outputFormat), size)
  }, [state.params, state.activePreset, state.activeLevel, t])

  // ── 변형 보기 (V1–V8) ─────────────────────────────────────
  const [vars, varDispatch] = useReducer(variationReducer, initialVariations)
  const freshSeeds = () => Array.from({ length: 9 }, randomSeed)
  const setVariationsOpen = useCallback(
    (open: boolean) => {
      if (!open) varDispatch({ type: 'CLOSE' })
      else if (state.imageFile)
        varDispatch({ type: 'OPEN', currentSeed: state.seed, seeds: freshSeeds(), custom: loadCustomPresets() })
    },
    [state.imageFile, state.seed],
  )
  // 이미지를 지우면 변형 보기도 닫는다
  useEffect(() => {
    if (!state.imageFile) varDispatch({ type: 'CLOSE' })
  }, [state.imageFile])

  const variationItems = useMemo(
    () =>
      vars.open
        ? vars.cells.map((c) => ({ key: c.key, params: cellParams(c, state.params), seed: c.seed }))
        : [],
    [vars.open, vars.cells, state.params],
  )
  const variationFrames = useVariationFrames(state.imageFile, state.params, variationItems)

  /** V4: 칸의 시드(또는 프리셋)를 현재 설정에 적용하고 단일 미리보기로 */
  const applyVariation = useCallback(
    (index: number) => {
      const cell = vars.cells[index]
      if (!cell) return
      if (cell.preset?.kind === 'builtin') dispatch({ type: 'SET_PRESET', payload: cell.preset.id })
      else if (cell.preset?.kind === 'custom') dispatch({ type: 'SET_PARAMS', payload: cell.preset.preset.params })
      dispatch({ type: 'SET_SEED', payload: cell.seed })
      varDispatch({ type: 'CLOSE' })
      track(`variation-apply-${vars.mode}`)
    },
    [vars.cells, vars.mode],
  )

  /** V5: 고른 칸을 현재 출력 설정으로 생성해 받기 (하나면 파일, 여럿이면 ZIP) */
  const downloadVariations = useCallback(async () => {
    const img = state.imageFile
    const chosen = vars.cells.filter((c) => c.selected)
    if (!img || chosen.length === 0) return
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    dispatch({ type: 'START' })
    let lastPct = -1
    try {
      const { exportVariations } = await import('./engine/batch')
      const res = await exportVariations(
        img,
        chosen.map((c) => ({ params: cellParams(c, state.params), seed: c.seed, tag: cellTag(c) })),
        {
          signal: ctrl.signal,
          onProgress: (p) => {
            const pct = Math.round(p * 100)
            if (pct !== lastPct) {
              lastPct = pct
              dispatch({ type: 'PROGRESS', payload: p })
            }
          },
        },
      )
      dispatch({ type: 'STOP' })
      downloadBlob(res.blob, res.filename)
      showToast(t.variations.saved(res.done, res.failed))
      track('variation-download')
    } catch (err) {
      if (isAbortError(err)) return
      dispatch({ type: 'STOP' })
      const raw = err instanceof Error ? err.message : t.app.genericError
      let message = raw === MP4_UNSUPPORTED ? t.app.mp4Unsupported : raw
      if (raw === SPRITE_TOO_BIG) {
        const s = sheetDims(img, state.params)
        message = t.output.spriteTooBig(s.width, s.height)
      }
      dispatch({ type: 'SET_ERROR', payload: message })
    }
  }, [state.imageFile, state.params, vars.cells, showToast, t])

  const handleCancel = useCallback(() => {
    abortRef.current?.abort()
    dispatch({ type: 'STOP' })
  }, [])

  // C4: 단축키 — Space 재생/정지, R 다시 섞기, Ctrl/⌘+Enter 생성, Esc 취소
  const shortcuts = useRef({
    togglePlay,
    handleReroll,
    handleGenerate,
    handleCancel,
    isProcessing: false,
    varOpen: false,
    varCells: 0,
    setVariationsOpen,
    applyVariation,
    batchOpen: false,
  })
  shortcuts.current = {
    togglePlay,
    handleReroll,
    handleGenerate,
    handleCancel,
    isProcessing: state.isProcessing,
    varOpen: vars.open,
    varCells: vars.cells.length,
    setVariationsOpen,
    applyVariation,
    batchOpen,
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
      const k = shortcuts.current
      // 일괄 처리 패널이 열려 있으면 메인 화면 단축키는 쓰지 않는다 (Esc는 패널이 처리)
      if (k.batchOpen) return
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        if (!k.isProcessing) k.handleGenerate()
        return
      }
      if (e.key === 'Escape' && k.isProcessing) {
        k.handleCancel()
        return
      }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return
      // 슬라이더 썸(role=slider)·버튼에 포커스가 있으면 Space는 그 요소의 동작
      if (e.key === ' ' && !(el && (el.getAttribute('role') === 'slider' || el.tagName === 'BUTTON'))) {
        e.preventDefault()
        k.togglePlay()
      } else if (e.key === 'r' || e.key === 'R') {
        k.handleReroll()
      } else if (e.key === 'v' || e.key === 'V') {
        // V: 변형 보기 켜고 끄기
        k.setVariationsOpen(!k.varOpen)
      } else if (k.varOpen && /^[1-9]$/.test(e.key) && Number(e.key) <= k.varCells) {
        // 1~9: 해당 칸 적용
        k.applyVariation(Number(e.key) - 1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // C3: 모바일 공유 시트로 바로 보내기 (파일 공유를 지원하는 브라우저에서만)
  const shareFile = useMemo(() => {
    const r = state.gifResult
    if (!r || typeof File === 'undefined') return null
    const file = new File([r.blob], r.filename, { type: r.blob.type })
    return navigator.canShare?.({ files: [file] }) ? file : null
  }, [state.gifResult])

  const handleShare = useCallback(async () => {
    if (!shareFile) return
    try {
      await navigator.share({ files: [shareFile], title: 'Line Boil Studio' })
      track('share')
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return // 사용자가 닫음
      showToast(t.app.shareFailed)
    }
  }, [shareFile, showToast, t])

  const handleDownload = useCallback(() => {
    if (!state.gifResult) return
    const a = document.createElement('a')
    a.href = state.gifResult.objectUrl
    a.download = state.gifResult.filename
    a.click()
  }, [state.gifResult])

  return (
    <div className="min-h-screen bg-surface text-ink">
      {/* Header */}
      <header className="sticky top-0 z-20 h-14 bg-surface/95 backdrop-blur border-b border-line px-4 flex items-center">
        <a
          href="./"
          onClick={(e) => {
            e.preventDefault()
            window.scrollTo({ top: 0, behavior: 'smooth' })
          }}
          className="flex items-center gap-2 sm:gap-3 shrink-0 hover:opacity-80 transition-opacity"
        >
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center bg-brand"
            aria-hidden="true"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="white"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 5 C 8 3, 16 9, 19 7" />
              <path d="M5 10 C 8 8, 16 14, 19 12" />
              <path d="M5 15 C 8 13, 16 19, 19 17" />
              <path d="M5 20 C 8 18, 16 24, 19 22" />
            </svg>
          </div>
          <h1 className="text-base sm:text-lg font-bold tracking-tight whitespace-nowrap text-ink">
            Line Boil Studio
          </h1>
        </a>

        <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
          <a
            href="https://github.com/hanataba227/line-boil-studio"
            target="_blank"
            rel="noopener noreferrer"
            title={t.header.githubTitle}
            className="hidden sm:inline-block whitespace-nowrap text-sm font-medium px-3 py-1.5 rounded-md transition-colors hover:bg-surface-hover text-ink-muted hover:text-ink-secondary"
          >
            GitHub
          </a>
          <a
            href="https://forms.gle/KSacKqNWgkF7i1RVA"
            target="_blank"
            rel="noopener noreferrer"
            title={t.header.feedbackTitle}
            className="whitespace-nowrap text-sm font-medium px-2 sm:px-3 py-1.5 rounded-md transition-colors hover:bg-surface-hover text-ink-muted hover:text-ink-secondary"
          >
            {t.header.feedback}
          </a>
          <a
            href="#guide"
            onClick={(e) => {
              e.preventDefault()
              scrollToGuide()
            }}
            title={t.header.guideTitle}
            className="flex items-center gap-1.5 whitespace-nowrap text-sm font-medium px-2 sm:px-3 py-1.5 rounded-md transition-colors hover:bg-surface-hover text-brand"
          >
            <span>{t.header.guide}</span>
          </a>
          <a
            href={t.lang === 'en' ? '../' : './en/'}
            hrefLang={t.lang === 'en' ? 'ko' : 'en'}
            title={t.header.otherLangTitle}
            className="whitespace-nowrap text-sm font-medium px-2 sm:px-3 py-1.5 rounded-md transition-colors hover:bg-surface-hover text-ink-muted hover:text-ink-secondary"
          >
            {t.header.otherLang}
          </a>
        </div>
      </header>

      {/* Error Banner */}
      {state.error && (
        <div
          role="alert"
          aria-live="assertive"
          className="bg-danger-subtle border-b border-danger-line px-4 py-2 text-sm text-danger-strong flex items-center gap-2"
        >
          <span className="flex-1">{state.error}</span>
          <button
            onClick={() => dispatch({ type: 'SET_ERROR', payload: null })}
            aria-label={t.header.closeError}
            className="px-2 text-danger hover:text-danger-strong cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Layout */}
      {/* 모바일: 세로 스크롤 / md+: 본문 + 우측 사이드바 */}
      <div className="flex flex-col md:flex-row">
        {/* Main Content - 2x2 Grid */}
        <main className="flex-1 min-w-0 p-4 md:p-6">
          <div className="max-w-4xl mx-auto space-y-4">
            {/* 상단행: A(ImageUploader) | B(GifPreview) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4" style={{ minHeight: '320px' }}>
              {/* A: 원본 이미지 업로드 */}
              <ImageUploader
                onUpload={handleImageUpload}
                imageFile={state.imageFile}
                pasteDisabled={batchOpen}
              />

              {/* B: 실시간 미리보기 / 최종 결과 */}
              <PreviewPane
                imageFile={state.imageFile}
                params={state.params}
                seed={state.seed}
                gifResult={state.gifResult}
                isProcessing={state.isProcessing}
                progress={state.progress}
                playing={playing && !vars.open}
                onTogglePlay={togglePlay}
                variations={
                  state.imageFile
                    ? {
                        open: vars.open,
                        onToggle: setVariationsOpen,
                        content: (
                          <VariationGrid
                            imageFile={state.imageFile}
                            params={state.params}
                            seed={state.seed}
                            state={vars}
                            frames={variationFrames.frames}
                            playing={playing}
                            busy={state.isProcessing}
                            onApply={applyVariation}
                            onToggleSelect={(key) => varDispatch({ type: 'TOGGLE_SELECT', key })}
                            onMode={(mode: VariationMode) =>
                              varDispatch({
                                type: 'SET_MODE',
                                mode,
                                currentSeed: state.seed,
                                seeds: freshSeeds(),
                                custom: loadCustomPresets(),
                              })
                            }
                            onCount={(count: VariationCount) => varDispatch({ type: 'SET_COUNT', count, seeds: freshSeeds() })}
                            onReshuffle={() => varDispatch({ type: 'RESHUFFLE', seeds: freshSeeds() })}
                            onNewPattern={() => varDispatch({ type: 'NEW_PATTERN', seed: randomSeed() })}
                            onDownload={downloadVariations}
                          />
                        ),
                      }
                    : undefined
                }
              />
            </div>

            {/* 하단행: C(ParameterSliders) | D(OutputControls) */}
            <div className="grid grid-cols-1 md:grid-cols-[1fr_220px] gap-4">
              {/* C: 파라미터 슬라이더 */}
              <ParameterSliders
                params={state.params}
                onChange={handleParamsChange}
                onReroll={handleReroll}
                onCopyLink={handleCopyLink}
                onModernize={handleModernize}
              />

              {/* D: 출력 설정 */}
              <OutputControls
                params={state.params}
                imageFile={state.imageFile}
                gifResult={state.gifResult}
                isProcessing={state.isProcessing}
                progress={state.progress}
                onGenerate={handleGenerate}
                onCancel={handleCancel}
                onParamsChange={handleParamsChange}
                onDownload={handleDownload}
                onShare={shareFile ? handleShare : undefined}
                onOpenBatch={openBatch}
              />
            </div>
          </div>
        </main>

        {/* Sidebar: 모바일은 본문 아래, md+는 우측 */}
        <aside className="w-full md:w-72 border-t md:border-t-0 md:border-l border-line shrink-0 md:sticky md:top-14 md:h-[calc(100vh-3.5rem)] md:overflow-y-auto">
          <Sidebar
            params={state.params}
            activePreset={state.activePreset}
            activeLevel={state.activeLevel}
            onPresetSelect={handlePresetSelect}
            onParamsChange={handleParamsChange}
            onReset={handleReset}
            imageFile={state.imageFile}
            seed={state.seed}
          />
        </aside>
      </div>

      <GuideSection />

      {batchOpen && (
        <Suspense fallback={null}>
          <BatchPanel
            params={state.params}
            seed={state.seed}
            summary={batchSummary}
            onClose={() => setBatchOpen(false)}
          />
        </Suspense>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-surface-inverse text-white text-sm px-4 py-2 rounded-lg shadow-lg max-w-[90vw]"
        >
          {toast}
        </div>
      )}
    </div>
  )
}
