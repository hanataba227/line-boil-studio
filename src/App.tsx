import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { ImageFile, ProcessingParams } from './types'
import { matchesPreset } from './constants/presets'
import { outputDims } from './engine/encoder'
import { fitPurpose } from './constants/purposes'
import { randomSeed } from './engine/rng'
import { initState, reducer } from './state/reducer'
import { HoldMask } from './state/hold-mask'
import { initialSettings, shareUrl, type Settings } from './state/persist'
import { canMix, cellParams, initialVariations, variationReducer } from './state/variations'
import { useCustomPresets } from './hooks/useCustomPresets'
import { useExport } from './hooks/useExport'
import { useImageInput } from './hooks/useImageInput'
import { useLayer } from './hooks/useLayer'
import { SECTION_HASH, useReceivedLink } from './hooks/useReceivedLink'
import { useShortcuts } from './hooks/useShortcuts'
import { VARIATION_LARGE_PX, VARIATION_PX, useVariationFrames } from './hooks/useVariationFrames'
import { SAMPLES, type SampleId } from './samples'
import { isSticker } from './utils/dpi'
import { inAppBrowser } from './utils/in-app'
import { matches, reducedMotion, scrollToElement } from './utils/motion'
import { track } from './analytics'
import { useT } from './i18n'
import { langHome } from './langs'
import { errorDetail } from './utils/error-detail'
import GetBar from './components/GetBar'
import { Faq, Guide } from './components/GuideSection'
import { LangLinks } from './components/LangLinks'
import { PresetList, Strength } from './components/PresetList'
import SiteFooter from './components/SiteFooter'
import Stage from './components/Stage'
import VariationGrid from './components/VariationGrid'
import { HoldRow } from './components/hold/HoldRow'
import FileTab from './components/settings/FileTab'
import ToolsTab from './components/settings/ToolsTab'
import WobbleTab from './components/settings/WobbleTab'
import { Button } from './components/ui/Button'
import { Icon } from './components/ui/Icon'
import { Tabs } from './components/ui/Tabs'
import { cx } from './utils/cx'

const loadBatch = () => import('./components/BatchPanel')
const loadHold = () => import('./components/hold/HoldScreen')
const BatchPanel = lazy(loadBatch)
const HoldScreen = lazy(loadHold)

/** 안내를 보여 주는 시간. 긴 문장은 읽을 만큼 더 둔다 */
const noticeMs = (text: string) => Math.max(3500, text.length * 80)
/** 세부 설정이 아래로 펼쳐져 작은 미리보기가 붙는 화면 (tailwind.config.js의 mini) */
const MINI = '(max-width: 79.99em) and (min-height: 37.5em)'
/** 세부 설정을 오른쪽에 따로 펼치는 화면 (tailwind.config.js의 roomy) */
const ROOMY = '(min-width: 80em)'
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
  /** 용도의 규격에 맞춘 설정. 그림을 보여 주는 곳에 쓰고, 고르는 곳에는 params를 쓴다 */
  const fit = useMemo(() => fitPurpose(params), [params])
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
  /** O 키를 누르고 있다 */
  const [showOriginal, setShowOriginal] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [tab, setTab] = useState<Tab>('wobble')
  const [batchOpen, setBatchOpen] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)

  const pageRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  /** "세부 설정" 버튼과 펼친 내용 */
  const settingsRef = useRef<HTMLDivElement>(null)
  const settingsToggle = useRef<HTMLButtonElement>(null)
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

  const { tidy } = link
  useEffect(() => {
    const check = () => {
      const id = SECTION_HASH.exec(window.location.hash)?.[1]
      if (!id) return
      tidy()
      requestAnimationFrame(() => scrollToElement(document.getElementById(id)))
    }
    check()
    window.addEventListener('hashchange', check)
    return () => window.removeEventListener('hashchange', check)
  }, [tidy])

  const items = useMemo(
    () => (vars.open ? vars.cells.map((c) => ({ key: c.key, params: fitPurpose(cellParams(c, params)), seed: c.seed })) : []),
    [vars.open, vars.cells, params],
  )
  const { frames } = useVariationFrames(
    shown,
    fit,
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
    showOriginal: setShowOriginal,
    applyCell,
    get,
    cancel: output.cancel,
  })

  // 아래로 펼친 내용이 화면 아래 버튼 뒤에 숨지 않게 그 자리로 옮긴다.
  // 오른쪽에 펼치는 화면에서는 첫 화면이 그대로라 옮기지 않는다
  const revealSettings = (smooth: boolean) => {
    const el = settingsRef.current
    if (!el || matches(ROOMY)) return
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
    // 오른쪽에 펼친 내용은 따로 스크롤되므로 고른 것이 보이게 둔다
    ;(checked('purpose') ?? checked('outputFormat'))?.focus({ preventScroll: !matches(ROOMY) })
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
    const { outputScale } = params
    const scale = isSticker(outputScale) ? t.purpose.names[outputScale] : t.output.scaleLabel(outputScale)
    const size =
      params.canvasRatio === 'original' || isSticker(outputScale)
        ? scale
        : `${params.canvasRatio} ${params.canvasSize === 'sns' ? t.output.sizeSns : scale}`
    return t.batch.summary(wobble, t.output.formatLabel(params.outputFormat), size)
  }

  const out = imageFile ? outputDims(imageFile, params) : null

  return (
    <>
      <div ref={pageRef}>
        {/* 이름 줄과 만드는 곳. 세부 설정을 오른쪽에 펼치면 그 자리만큼만 왼쪽으로 비킨다 */}
        <div
          className={cx(
            'relative mx-auto max-w-[75rem] motion-safe:transition-[margin] motion-safe:duration-200',
            settingsOpen && 'roomy:mr-[max(23.5rem,calc((100%_-_75rem)_/_2))]',
          )}
        >
          <header className="flex min-h-[4.5rem] flex-wrap items-center justify-between gap-x-4 px-8 narrow:px-5 low:min-h-14">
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
              {(['guide', 'faq'] as const).map((id) => (
                <a
                  key={id}
                  href={`#${id}`}
                  onClick={(e) => {
                    e.preventDefault()
                    scrollToElement(document.getElementById(id))
                  }}
                  className={cx(NAV_LINK, id === 'faq' && 'phone:hidden')}
                >
                  {t.header[id]}
                </a>
              ))}
              {/* 받은 떨림을 구경하는 중이면 언어를 바꿔도 그대로 보인다 */}
              <LangLinks href={(lang) => langHome(t.lang, lang) + link.hash} className={NAV_LINK} />
            </nav>
          </header>

          {/* 좁은 화면은 한 줄로 늘어놓는다: 이름 → 그림 → 떨림 → 세기 → 세부 설정 → 받기 */}
          <main
            className={cx(
              'grid items-start px-8 wide:min-h-[calc(100vh-4.5rem)] wide:grid-cols-[minmax(0,1fr)_min(23.75rem,50%)] wide:gap-x-[4.5rem] narrow:grid-cols-[minmax(0,1fr)] narrow:gap-4 narrow:px-5',
              // 넓은 화면: 1행 제목부터 세부 설정까지, 2행 버튼, 3행 그 아래 줄. 그림은 1~2행에, 그림 밑의 줄은 3행에 맞춘다
              'roomy:grid-rows-[auto_auto_auto_1fr] roomy:pt-[min(3vh,2.5rem)]',
              // 패널이 차지한 만큼 사이를 좁혀 그림의 크기를 지킨다
              settingsOpen && 'roomy:gap-x-[clamp(1.5rem,calc(100vw_-_79.5rem),4.5rem)]',
            )}
          >
            <div ref={stageRef} className="min-w-0 wide:h-full roomy:row-span-4 roomy:grid roomy:grid-cols-[minmax(0,1fr)] roomy:grid-rows-subgrid">
              <Stage
                image={shown}
                sample={imageFile ? null : sample}
                params={fit}
                seed={seed}
                hold={hold}
                playing={playing && !holdLayer.open}
                showOriginal={showOriginal}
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
                      showOriginal={showOriginal}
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


            <div className="wide:pt-[min(3vh,2.5rem)] roomy:row-span-4 roomy:grid roomy:grid-cols-[minmax(0,1fr)] roomy:grid-rows-subgrid roomy:pt-0 narrow:contents">
              <div className="narrow:contents">
                <div className="mb-4 narrow:-order-1 narrow:mb-0">
                  <h1 className="text-hero font-semibold text-ink narrow:text-title">{t.header.name}</h1>
                  {/* 받은 떨림을 보는 동안에만. 돌아가기 버튼은 문장 다음에 읽힌다 */}
                  {(link.received || link.canGoBack) && (
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3">
                      {link.received && (
                        <p className="text-list text-ink narrow:text-base">{imageFile || inApp ? t.app.receivedShort : t.app.received}</p>
                      )}
                      {link.canGoBack && (
                        <Button look="link" onClick={goBack} className="ml-auto">
                          {t.app.back}
                        </Button>
                      )}
                    </div>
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

                <div ref={settingsRef} className="narrow:order-1 narrow:-mt-2">
                  <button
                    ref={settingsToggle}
                    type="button"
                    aria-expanded={settingsOpen}
                    aria-controls="settings-panel"
                    onClick={() => toggleSettings(!settingsOpen)}
                    className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-4 pl-3 text-left text-ink roomy:aria-expanded:bg-surface narrow:pl-0"
                  >
                    {t.settings.title}
                    {/* 아래로 펼치는 화면에서는 아래와 위를, 오른쪽에 펼치는 화면에서는 오른쪽과 왼쪽을 본다 */}
                    <span
                      aria-hidden="true"
                      className={cx(
                        'mr-3.5 h-2 w-2 shrink-0 border-b-2 border-r-2 border-line-strong roomy:translate-y-0',
                        settingsOpen
                          ? 'translate-y-0.5 rotate-[225deg] roomy:rotate-[135deg]'
                          : '-translate-y-0.5 rotate-45 roomy:-rotate-45',
                      )}
                    />
                  </button>
                  {settingsOpen && (
                    <div
                      id="settings-panel"
                      role="region"
                      aria-label={t.settings.title}
                      className="roomy:absolute roomy:inset-y-0 roomy:left-full roomy:w-[23.5rem] roomy:overflow-y-auto roomy:overscroll-contain roomy:border-l roomy:border-line roomy:px-5 roomy:pb-6 roomy:motion-safe:animate-[panel-in_180ms_ease-out]"
                    >
                      <div className="hidden min-h-[4.5rem] items-center justify-between roomy:flex low:min-h-14">
                        <h2 className="text-list font-semibold text-ink">{t.settings.title}</h2>
                        <Button
                          look="plain"
                          aria-label={t.settings.close}
                          className="-mr-3"
                          onClick={() => {
                            toggleSettings(false)
                            settingsToggle.current?.focus()
                          }}
                        >
                          <Icon name="close" />
                        </Button>
                      </div>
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
                    </div>
                  )}
                </div>
              </div>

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
                error={state.error ?? (previewError && t.stage.error(errorDetail(t, previewError)))}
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
        </div>

        <Guide />
        <Faq />
        <SiteFooter />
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
            params={fit}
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
