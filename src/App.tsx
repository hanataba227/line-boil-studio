import { useCallback, useReducer, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { ImageFile, ProcessingParams, PresetName } from './types'
import { exportAnimation } from './engine/encoder'
import { isAbortError } from './engine/frame-client'
import { initialState, reducer } from './state/reducer'
import ImageUploader from './components/ImageUploader'
import ParameterSliders from './components/ParameterSliders'
import PreviewPane from './components/PreviewPane'
import OutputControls from './components/OutputControls'
import Sidebar from './components/Sidebar'

// ─── App Component ────────────────────────────────────────────────────────────

export default function App() {
  const [state, dispatch] = useReducer(reducer, initialState)
  const abortRef = useRef<AbortController | null>(null)

  // 결과가 교체/삭제되면 이전 objectUrl 해제
  useEffect(() => {
    const url = state.gifResult?.objectUrl
    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [state.gifResult])

  // 언마운트 시 진행 중 작업 취소
  useEffect(() => () => abortRef.current?.abort(), [])

  const handleImageUpload = useCallback((imageFile: ImageFile) => {
    abortRef.current?.abort()
    dispatch({ type: 'SET_IMAGE', payload: imageFile })
  }, [])

  const handleParamsChange = useCallback((params: Partial<ProcessingParams>) => {
    dispatch({ type: 'SET_PARAMS', payload: params })
  }, [])

  const handlePresetSelect = useCallback((preset: PresetName) => {
    dispatch({ type: 'SET_PRESET', payload: preset })
  }, [])

  const handleReroll = useCallback(() => dispatch({ type: 'REROLL' }), [])

  const handleGenerate = useCallback(async () => {
    if (!state.imageFile) {
      dispatch({ type: 'SET_ERROR', payload: '이미지를 먼저 업로드해주세요.' })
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
        URL.revokeObjectURL(result.objectUrl)
        return
      }
      dispatch({ type: 'DONE', payload: result })
    } catch (err) {
      if (isAbortError(err)) return
      dispatch({ type: 'STOP' })
      const message = err instanceof Error ? err.message : '생성 중 오류가 발생했습니다.'
      dispatch({ type: 'SET_ERROR', payload: message })
    }
  }, [state.imageFile, state.params, state.seed])

  const handleCancel = useCallback(() => {
    abortRef.current?.abort()
    dispatch({ type: 'STOP' })
  }, [])

  const handleDownload = useCallback(() => {
    if (!state.gifResult) return
    const a = document.createElement('a')
    a.href = state.gifResult.objectUrl
    a.download = state.gifResult.filename
    a.click()
  }, [state.gifResult])

  return (
    <div className="min-h-screen bg-white text-[#1A1A1A]">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-4 py-3 flex items-center">
        <Link to="/" className="flex items-center gap-3 hover:opacity-80 transition-opacity">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ backgroundColor: '#6C63FF' }}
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
          <h1 className="text-lg font-bold tracking-tight" style={{ color: '#1A1A1A' }}>
            Line Boil Studio
          </h1>
        </Link>

        <div className="ml-auto flex items-center gap-1">
          <a
            href="https://github.com/hanataba227/line-boil-studio"
            target="_blank"
            rel="noopener noreferrer"
            title="소스 코드 (GitHub)"
            className="text-sm font-medium px-3 py-1.5 rounded-md transition-colors hover:bg-gray-100 text-gray-500 hover:text-gray-700"
          >
            GitHub
          </a>
          <a
            href="https://forms.gle/KSacKqNWgkF7i1RVA"
            target="_blank"
            rel="noopener noreferrer"
            title="건의사항 및 오류 제보"
            className="text-sm font-medium px-3 py-1.5 rounded-md transition-colors hover:bg-gray-100 text-gray-500 hover:text-gray-700"
          >
            건의함
          </a>
          <Link
            to="/guide"
            title="파라미터 설명 및 프리셋 안내"
            className="flex items-center gap-1.5 text-sm font-medium px-3 py-1.5 rounded-md transition-colors hover:bg-gray-100"
            style={{ color: '#6C63FF' }}
          >
            <span>사용법</span>
          </Link>
        </div>
      </header>

      {/* Error Banner */}
      {state.error && (
        <div
          role="alert"
          aria-live="assertive"
          className="bg-red-50 border-b border-red-200 px-4 py-2 text-sm text-red-700 flex items-center gap-2"
        >
          <span className="flex-1">{state.error}</span>
          <button
            onClick={() => dispatch({ type: 'SET_ERROR', payload: null })}
            aria-label="오류 메시지 닫기"
            className="px-2 text-red-500 hover:text-red-700 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Layout */}
      {/* 모바일: 세로 스크롤 / md+: 본문 + 우측 사이드바 */}
      <div className="flex flex-col md:flex-row md:h-[calc(100vh-56px)] md:overflow-hidden">
        {/* Main Content - 2x2 Grid */}
        <main className="flex-1 md:overflow-y-auto p-4 md:p-6">
          <div className="max-w-4xl mx-auto space-y-4">
            {/* 상단행: A(ImageUploader) | B(GifPreview) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4" style={{ minHeight: '320px' }}>
              {/* A: 원본 이미지 업로드 */}
              <ImageUploader
                onUpload={handleImageUpload}
                imageFile={state.imageFile}
              />

              {/* B: 실시간 미리보기 / 최종 결과 */}
              <PreviewPane
                imageFile={state.imageFile}
                params={state.params}
                seed={state.seed}
                gifResult={state.gifResult}
                isProcessing={state.isProcessing}
                progress={state.progress}
              />
            </div>

            {/* 하단행: C(ParameterSliders) | D(OutputControls) */}
            <div className="grid grid-cols-1 md:grid-cols-[1fr_220px] gap-4">
              {/* C: 파라미터 슬라이더 */}
              <ParameterSliders
                params={state.params}
                onChange={handleParamsChange}
                onReroll={handleReroll}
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
              />
            </div>
          </div>
        </main>

        {/* Sidebar: 모바일은 본문 아래, md+는 우측 */}
        <aside className="w-full md:w-72 border-t md:border-t-0 md:border-l border-gray-200 md:overflow-y-auto shrink-0">
          <Sidebar
            params={state.params}
            activePreset={state.activePreset}
            onPresetSelect={handlePresetSelect}
            onParamsChange={handleParamsChange}
          />
        </aside>
      </div>
    </div>
  )
}
