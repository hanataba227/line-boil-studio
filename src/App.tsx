import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { ImageFile, ProcessingParams } from './types'
import { matchesPreset } from './constants/presets'
import { outputDims } from './engine/encoder'
import { randomSeed } from './engine/rng'
import { initState, reducer } from './state/reducer'
import { HoldMask } from './state/hold-mask'
import { initialSettings, shareUrl, type Settings } from './state/persist'
import { canMix, cellParams, initialVariations, variationReducer } from './state/variations'
import { useCustomPresets } from './hooks/useCustomPresets'
import { useExport } from './hooks/useExport'
import { useImageInput } from './hooks/useImageInput'
import { useLayer } from './hooks/useLayer'
import { GUIDE_HASH, useReceivedLink } from './hooks/useReceivedLink'
import { useShortcuts } from './hooks/useShortcuts'
import { VARIATION_LARGE_PX, VARIATION_PX, useVariationFrames } from './hooks/useVariationFrames'
import { SAMPLES, type SampleId } from './samples'
import { inAppBrowser } from './utils/in-app'
import { matches, reducedMotion, scrollToElement } from './utils/motion'
import { track } from './analytics'
import { useT } from './i18n'
import GetBar from './components/GetBar'
import GuideSection, { Summary } from './components/GuideSection'
import PointWord from './components/PointWord'
import { PresetList, Strength } from './components/PresetList'
import Stage from './components/Stage'
import VariationGrid from './components/VariationGrid'
import { HoldRow } from './components/hold/HoldRow'
import FileTab from './components/settings/FileTab'
import ToolsTab from './components/settings/ToolsTab'
import WobbleTab from './components/settings/WobbleTab'
import { Button } from './components/ui/Button'
import { Tabs } from './components/ui/Tabs'

const loadBatch = () => import('./components/BatchPanel')
const loadHold = () => import('./components/hold/HoldScreen')
const BatchPanel = lazy(loadBatch)
const HoldScreen = lazy(loadHold)

/** 안내를 보여 주는 시간. 긴 문장은 읽을 만큼 더 둔다 */
const noticeMs = (text: string) => Math.max(3500, text.length * 80)
/** 작은 미리보기가 붙는 화면 (tailwind.config.js의 mini) */
const MINI = '(max-width: 58.8124em) and (min-height: 37.5em)'
const GITHUB = 'https://github.com/hanataba227/line-boil-studio'
const FEEDBACK = 'https://forms.gle/KSacKqNWgkF7i1RVA'
const NAV_LINK = 'flex min-h-11 items-center hover:text-ink'

type Tab = 'wobble' | 'file' | 'tools'

const freshSeeds = () => Array.from({ length: 9 }, randomSeed)

export default function App() {
  const t = useT()
  // 초기화 함수는 순수해야 한다 (StrictMode에서 두 번 호출됨)
  const [state, dispatch] = useReducer(reducer, undefined, () =>
    initState(initialSettings(window.location.hash, randomSeed())),
  )
  const { params, seed, imageFile } = state
  const [vars, varDispatch] = useReducer(variationReducer, initialVariations)
  const custom = useCustomPresets()
  const [inApp] = useState(() => inAppBrowser())

  const [sample, setSample] = useState<SampleId>('window')
  /** 화면에 보이는 그림. 샘플은 state에 넣지 않는다 */
  const shown = imageFile ?? SAMPLES.find((s) => s.id === sample)!.image
  /** 떨지 않을 곳. 그림에 딸린 값이라 그림이 바뀌면 비어 있는 채로 시작한다 */
  const hold = useMemo(() => new HoldMask(shown), [shown])
  const holdOpener = useRef<HTMLButtonElement>(null)

  const [playing, setPlaying] = useState(() => !reducedMotion())
  const clearError = useCallback(() => dispatch({ type: 'SET_ERROR', payload: null }), [])
  const togglePlay = useCallback(() => {
    clearError()
    setPlaying((p) => !p)
  }, [clearError])
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [tab, setTab] = useState<Tab>('wobble')
  const [guideOpen, setGuideOpen] = useState(false)
  const [batchOpen, setBatchOpen] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)

  const pageRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const settingsRef = useRef<HTMLDetailsElement>(null)
  const getRef = useRef<HTMLButtonElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  /** 일괄 처리 창을 연 버튼. 창 코드를 받는 동안 inert가 되어 포커스를 잃으므로 미리 기억한다 */
  const batchOpener = useRef<HTMLElement | null>(null)

  // 잠깐 보여 주는 안내. 같은 문장이 이어져도 시간을 다시 잰다
  const [notice, setNotice] = useState<{ text: string; ms: number } | null>(null)
  const report = useCallback((text: string, ms = noticeMs(text)) => setNotice({ text, ms }), [])
  const notify = useCallback(
    (text: string, ms?: number) => {
      // 오류가 먼저 보이므로, 남아 있던 오류를 지워야 새 안내가 보인다
      clearError()
      report(text, ms)
    },
    [clearError, report],
  )
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(null), notice.ms)
    return () => clearTimeout(id)
  }, [notice])
  const fail = useCallback((message: string) => dispatch({ type: 'SET_ERROR', payload: message }), [])

  // ── 비교 화면 ────────────────────────────────────────────────
  /** 비교를 연 부품. 닫으면 여기로 돌아온다 */
  const opener = useRef<HTMLElement | null>(null)
  const openCompare = useCallback(() => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    flushSync(() => varDispatch({ type: 'OPEN', currentSeed: seed, seeds: freshSeeds(), custom: custom.presets }))
    scrollToElement(stageRef.current)
    stageRef.current?.querySelector<HTMLElement>('ul button')?.focus({ preventScroll: true })
  }, [seed, custom.presets])
  const closeCompare = useCallback(() => {
    // 격자 안에 있던 포커스는 사라지므로 옮긴다
    const inside = !!stageRef.current?.contains(document.activeElement)
    flushSync(() => varDispatch({ type: 'CLOSE' }))
    if (!inside) return
    const back = opener.current
    const usable = back?.isConnected && back !== document.body && back.offsetParent !== null
    const target = usable ? back : document.querySelector<HTMLElement>('input[name="wobble"]:checked, input[name="wobble"]')
    target?.focus({ preventScroll: true })
  }, [])

  // ── 설정 저장, 받은 링크, 주소 ─────────────────────────────────
  const link = useReceivedLink({
    settings: { params, seed },
    paused: batchOpen,
    inApp,
    apply: (next: Settings) => {
      if (vars.open) closeCompare()
      dispatch({ type: 'APPLY', payload: next })
    },
    notify,
    fail: (message) => dispatch({ type: 'SET_ERROR', payload: message, stays: true }),
    t,
  })
  const { resume } = link
  const holdLayer = useLayer(resume)
  /** 그림을 열거나 파일을 만드는 중, 또는 다른 창이 열려 있다 */
  const busyRef = useRef(false)
  /** 세부 설정에서 보고 있는 곳. 기다리는 동안 다른 곳으로 옮겼으면 창을 열지 않는다 */
  const placeRef = useRef('')
  placeRef.current = [tab, settingsOpen, vars.open].join()
  /** 창의 코드를 다 받은 뒤에 연다. 받지 못하면 화면은 그대로 두고 알린다 */
  const openWhenReady = (load: () => Promise<unknown>, open: () => void) => {
    clearError()
    const from = placeRef.current
    load().then(
      () => busyRef.current || placeRef.current !== from || open(),
      () => fail(t.app.openFailed),
    )
  }
  const goBack = () => {
    link.goBack()
    // 누른 버튼이 사라진다. 낮은 화면에서는 금색 버튼과 안내가 화면 밖에 있으므로 보이게 옮긴다
    getRef.current?.focus()
  }

  const openGuide = useCallback(() => {
    flushSync(() => setGuideOpen(true))
    scrollToElement(document.getElementById('guide'))
  }, [])
  const { tidy } = link
  useEffect(() => {
    const check = () => {
      if (!GUIDE_HASH.test(window.location.hash)) return
      tidy()
      setGuideOpen(true)
      requestAnimationFrame(() => scrollToElement(document.getElementById('guide')))
    }
    check()
    window.addEventListener('hashchange', check)
    return () => window.removeEventListener('hashchange', check)
  }, [tidy])

  const items = useMemo(
    () => (vars.open ? vars.cells.map((c) => ({ key: c.key, params: cellParams(c, params), seed: c.seed })) : []),
    [vars.open, vars.cells, params],
  )
  const { frames } = useVariationFrames(
    shown,
    params,
    items,
    vars.cells.length <= 4 ? VARIATION_LARGE_PX : VARIATION_PX,
    hold,
  )

  const applyCell = (index: number) => {
    const cell = vars.cells[index]
    if (!cell) return
    if (cell.preset?.kind === 'builtin') dispatch({ type: 'SET_PRESET', payload: cell.preset.id })
    else if (cell.preset?.kind === 'custom') dispatch({ type: 'SET_PARAMS', payload: cell.preset.preset.params })
    dispatch({ type: 'SET_SEED', payload: cell.seed })
    closeCompare()
    notify(t.app.applied)
    track(`variation-apply-${vars.mode}`)
  }

  // ── 받기와 그림 넣기 ──────────────────────────────────────────
  const output = useExport({ state, dispatch, vars, hold, received: link.received, inApp, notify, report, t })

  const input = useImageInput({
    messages: t.uploader,
    disabled: batchOpen,
    blocked: holdLayer.open,
    onImage: (image: ImageFile) => {
      output.cancel()
      setNotice(null)
      dispatch({ type: 'SET_IMAGE', payload: image })
      varDispatch({ type: 'CLEAR_SELECTION' })
      if (vars.open) closeCompare()
    },
    onError: fail,
  })
  busyRef.current = state.isProcessing || input.opening || batchOpen || holdLayer.open
  const chooseFile = () => {
    clearError()
    fileRef.current?.click()
  }
  const get = () => {
    if (!input.opening) output.get()
  }

  const change = useCallback((next: Partial<ProcessingParams>) => dispatch({ type: 'SET_PARAMS', payload: next }), [])
  const reroll = useCallback(() => dispatch({ type: 'REROLL' }), [])
  const reshuffle = () => varDispatch({ type: 'RESHUFFLE', seeds: freshSeeds() })
  const newPattern = () => varDispatch({ type: 'NEW_PATTERN', seed: randomSeed() })

  useShortcuts({
    disabled: batchOpen || holdLayer.open,
    processing: state.isProcessing,
    cells: vars.open ? vars.cells.length : 0,
    togglePlay,
    reroll,
    // 화면의 버튼과 같은 때에만
    mix: () => {
      if (state.isProcessing || !canMix(vars)) return
      if (vars.mode === 'seed') reshuffle()
      else newPattern()
    },
    toggleCompare: () => (vars.open ? closeCompare() : openCompare()),
    applyCell,
    get,
    cancel: output.cancel,
  })

  // 펼친 내용이 화면 아래 버튼 뒤에 숨지 않게 그 자리로 옮긴다
  const revealSettings = (smooth: boolean) => {
    const el = settingsRef.current
    if (!el) return
    // 휴대폰에서는 작은 미리보기가 붙을 자리를 남긴다 (이미 붙어 있으면 CSS가 비켜 준다)
    const room = !vars.open && matches(MINI) && !('mini' in document.documentElement.dataset)
    el.style.scrollMarginTop = room ? '174px' : ''
    if (smooth) scrollToElement(el)
    else el.scrollIntoView?.({ block: 'start' })
  }
  const toggleSettings = (open: boolean) => {
    if (open === settingsOpen) return
    flushSync(() => setSettingsOpen(open))
    if (open) revealSettings(true)
  }

  // 세부 설정을 지나 사용법까지 내려가면 작은 미리보기를 거둔다
  const [settingsSeen, setSettingsSeen] = useState(true)
  useEffect(() => {
    const el = settingsRef.current
    if (!settingsOpen || !el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver((entries) => setSettingsSeen(entries[entries.length - 1].isIntersecting), {
      rootMargin: '-174px 0px 0px 0px',
    })
    io.observe(el)
    return () => {
      io.disconnect()
      setSettingsSeen(true)
    }
  }, [settingsOpen])

  /** "형식·크기": 파일 묶음을 펴고 고른 용도로, 직접 고른 설정이면 형식으로 옮긴다 */
  const openFormat = () => {
    flushSync(() => {
      setSettingsOpen(true)
      setTab('file')
    })
    revealSettings(false)
    const checked = (name: string) => settingsRef.current?.querySelector<HTMLElement>(`input[name="${name}"]:checked`)
    ;(checked('purpose') ?? checked('outputFormat'))?.focus({ preventScroll: true })
  }

  const copyLink = async () => {
    const url = shareUrl({ params, seed })
    const painted = !hold.stats.empty
    try {
      await navigator.clipboard.writeText(url)
      notify(painted ? t.app.linkCopiedPainted : t.app.linkCopied)
      track('share-link')
    } catch {
      window.prompt(painted ? t.app.copyPromptPainted : t.app.copyPrompt, url)
    }
  }

  // ── 여러 장 한꺼번에, 떨지 않을 곳 칠하기 ───────────────────────
  const covered = batchOpen || holdLayer.open
  // 창이 열려 있는 동안 뒤쪽 화면은 누를 수도, 포커스를 받을 수도, 스크롤할 수도 없다
  useLayoutEffect(() => {
    if (pageRef.current) pageRef.current.inert = covered
    if (!covered) return
    const { style, clientWidth } = document.documentElement
    // 스크롤 막대가 사라진 만큼 채워 뒤쪽 화면이 옆으로 움직이지 않게 한다
    style.paddingRight = `${Math.max(0, window.innerWidth - clientWidth)}px`
    style.overflow = 'hidden'
    return () => {
      style.paddingRight = ''
      style.overflow = ''
    }
  }, [covered])

  /** 기본 떨림과 겹치지 않을 때만, 지금 설정과 같은 내 프리셋 */
  const mine = state.activePreset ? null : (custom.presets.find((x) => matchesPreset(params, x.params)) ?? null)

  const batchSummary = () => {
    const { activePreset, activeLevel } = state
    const wobble = activePreset
      ? t.presets[activePreset].name + (activeLevel ? ` (${t.wobbles.level} ${t.wobbles.levels[activeLevel]})` : '')
      : (mine?.name ?? t.wobbles.customShort)
    const scale = t.output.scaleLabel(params.outputScale)
    const size =
      params.canvasRatio === 'original'
        ? scale
        : `${params.canvasRatio} ${params.canvasSize === 'sns' ? t.output.sizeSns : scale}`
    return t.batch.summary(wobble, t.output.formatLabel(params.outputFormat), size)
  }

  const out = imageFile ? outputDims(imageFile, params) : null

  return (
    <>
      <div ref={pageRef}>
        <header className="mx-auto flex min-h-[4.5rem] max-w-[75rem] flex-wrap items-center justify-between gap-x-4 px-8 narrow:px-5 low:min-h-14">
          <a
            href="./"
            onClick={(e) => {
              e.preventDefault()
              window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' })
            }}
            className={`${NAV_LINK} text-list font-semibold text-ink`}
          >
            {t.header.name}
          </a>
          <nav aria-label={t.header.menu} className="flex flex-wrap gap-x-7 text-ui narrow:gap-x-4">
            <a
              href="#guide"
              onClick={(e) => {
                e.preventDefault()
                openGuide()
              }}
              className={NAV_LINK}
            >
              {t.header.guide}
            </a>
            <a href={FEEDBACK} target="_blank" rel="noopener noreferrer" title={t.header.feedbackTitle} className={`${NAV_LINK} tiny:hidden`}>
              {t.header.feedback}
            </a>
            <a
              // 받은 떨림을 구경하는 중이면 언어를 바꿔도 그대로 보인다
              href={(t.lang === 'en' ? '../' : './en/') + link.hash}
              hrefLang={t.lang === 'en' ? 'ko' : 'en'}
              lang={t.lang === 'en' ? 'ko' : 'en'}
              title={t.header.otherLangTitle}
              className={NAV_LINK}
            >
              {t.header.otherLang}
            </a>
          </nav>
        </header>

        {/* 좁은 화면은 한 줄로 늘어놓는다: 단어 → 그림 → 떨림 → 세기 → 세부 설정 → 받기 */}
        <main className="mx-auto grid max-w-[75rem] items-start px-8 wide:min-h-[calc(100vh-4.5rem)] wide:grid-cols-[minmax(0,1fr)_min(23.75rem,50%)] wide:gap-[4.5rem] narrow:grid-cols-[minmax(0,1fr)] narrow:gap-4 narrow:px-5">
          <div ref={stageRef} className="min-w-0 wide:h-full">
            <Stage
              image={shown}
              sample={imageFile ? null : sample}
              params={params}
              seed={seed}
              hold={hold}
              playing={playing && !holdLayer.open}
              dragging={input.dragging}
              mini={settingsOpen && settingsSeen}
              onTogglePlay={togglePlay}
              onReroll={reroll}
              onSample={(id) => {
                clearError()
                setSample(id)
              }}
              onError={setPreviewError}
              compare={
                vars.open && (
                  <VariationGrid
                    image={shown}
                    params={params}
                    seed={seed}
                    state={vars}
                    frames={frames}
                    playing={playing}
                    busy={state.isProcessing}
                    selectable={!!imageFile}
                    onApply={applyCell}
                    onToggleSelect={(key) => varDispatch({ type: 'TOGGLE_SELECT', key })}
                    onMode={(mode) =>
                      varDispatch({ type: 'SET_MODE', mode, currentSeed: seed, seeds: freshSeeds(), custom: custom.presets })
                    }
                    onCount={(count) => varDispatch({ type: 'SET_COUNT', count, seeds: freshSeeds() })}
                    onReshuffle={reshuffle}
                    onNewPattern={newPattern}
                    onTogglePlay={togglePlay}
                    onClose={closeCompare}
                  />
                )
              }
            />
          </div>

          <div className="wide:pt-[min(3vh,2.5rem)] narrow:contents">
            {/* 돌아가기 버튼은 문장 다음에 읽히고 단어 옆 빈자리에 보인다. 글자가 크면 줄을 바꾼다 */}
            <div className="mb-4 flex flex-wrap items-end justify-between narrow:-order-1 narrow:mb-0">
              <PointWord playing={playing} />
              <h1 className="order-2 w-full text-list text-ink narrow:text-base">
                <span className="sr-only">{t.app.word}. </span>
                {!link.received ? t.app.tagline : imageFile || inApp ? t.app.receivedShort : t.app.received}
              </h1>
              {link.canGoBack && (
                <Button look="link" onClick={goBack} className="order-1 ml-auto">
                  {t.app.back}
                </Button>
              )}
            </div>

            <PresetList
              active={state.activePreset}
              playing={playing}
              onSelect={(id) => dispatch({ type: 'SET_PRESET', payload: id })}
            />
            <Strength
              active={state.activePreset}
              level={state.activeLevel}
              mine={mine?.name ?? null}
              old={params.calc === 1}
              onLevel={(level) => state.activePreset && dispatch({ type: 'SET_PRESET', payload: state.activePreset, level })}
              onModernize={() => dispatch({ type: 'MODERNIZE' })}
            />

            <details
              ref={settingsRef}
              open={settingsOpen}
              onToggle={(e) => toggleSettings(e.currentTarget.open)}
              className="narrow:order-1 narrow:-mt-2"
            >
              <Summary className="min-h-12 pl-3 narrow:pl-0">{t.settings.title}</Summary>
              {settingsOpen && (
                <Tabs<Tab>
                  label={t.settings.title}
                  value={tab}
                  tabs={(['wobble', 'file', 'tools'] as const).map((value) => ({ value, label: t.settings.tabs[value] }))}
                  onChange={setTab}
                >
                  {tab === 'wobble' && (
                    <WobbleTab params={params} image={shown} onChange={change}>
                      <HoldRow hold={hold} openerRef={holdOpener} busy={state.isProcessing || input.opening} onOpen={() => openWhenReady(loadHold, holdLayer.show)} />
                    </WobbleTab>
                  )}
                  {tab === 'file' && (
                    <FileTab
                      params={params}
                      image={imageFile}
                      mixed={!!imageFile && vars.open && vars.cells.some((c) => c.selected && c.preset)}
                      onChange={change}
                    />
                  )}
                  {tab === 'tools' && (
                    <ToolsTab
                      params={params}
                      custom={custom}
                      activeId={mine?.id ?? null}
                      busy={state.isProcessing}
                      onCompare={openCompare}
                      onBatch={() => {
                        batchOpener.current = document.activeElement as HTMLElement | null
                        openWhenReady(loadBatch, () => {
                          setBatchOpen(true)
                          track('batch-open')
                        })
                      }}
                      onCopyLink={copyLink}
                      onReset={() => {
                        dispatch({ type: 'RESET' })
                        notify(hold.stats.empty ? t.app.resetDone : t.app.resetPainted)
                      }}
                      onApply={(preset) => change(preset.params)}
                      notify={notify}
                      onError={fail}
                    />
                  )}
                </Tabs>
              )}
            </details>

            <GetBar
              buttonRef={getRef}
              hasImage={!!imageFile}
              inApp={inApp}
              opening={input.opening}
              progress={state.isProcessing ? (state.progress ?? 0) : null}
              format={t.output.formatLabel(params.outputFormat)}
              picked={output.picked}
              ready={output.ready !== null}
              done={output.done}
              size={out ? t.common.size(out.fullW, out.fullH) : ''}
              blocked={output.blocked}
              error={state.error ?? (previewError && t.stage.error(previewError))}
              notice={notice?.text ?? null}
              onChoose={chooseFile}
              onGet={get}
              onCancel={() => {
                output.cancel()
                getRef.current?.focus({ preventScroll: true })
              }}
              onShare={output.share}
              onFormat={openFormat}
            />
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              tabIndex={-1}
              aria-label={t.get.fileInput}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                void input.take(file)
              }}
            />
          </div>
        </main>

        <GuideSection open={guideOpen} onOpen={setGuideOpen} />

        <footer className="mx-auto flex max-w-[75rem] flex-wrap items-center justify-between gap-x-8 gap-y-2 px-8 pb-10 text-sm narrow:px-5">
          <p>{t.footer.notice}</p>
          <div className="flex flex-wrap gap-x-6">
            {[
              [GITHUB, t.footer.source],
              [`${import.meta.env.BASE_URL}licenses.txt`, t.footer.licenses],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className={`${NAV_LINK} underline decoration-line-strong underline-offset-4`}
              >
                {label}
              </a>
            ))}
          </div>
        </footer>
      </div>

      {batchOpen && (
        <Suspense fallback={null}>
          <BatchPanel
            params={params}
            seed={seed}
            summary={batchSummary()}
            inApp={inApp}
            painted={!hold.stats.empty}
            returnTo={batchOpener}
            onClose={() => {
              flushSync(() => setBatchOpen(false))
              link.resume()
            }}
          />
        </Suspense>
      )}

      {holdLayer.open && (
        <Suspense fallback={null}>
          <HoldScreen
            image={shown}
            params={params}
            seed={seed}
            playing={playing}
            hold={hold}
            returnTo={holdOpener}
            onTogglePlay={togglePlay}
            onClose={holdLayer.hide}
          />
        </Suspense>
      )}
    </>
  )
}
