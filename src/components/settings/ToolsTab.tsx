import { useRef, useState, type ReactNode } from 'react'
import type { ProcessingParams, SavedPreset } from '../../types'
import type { CustomPresets } from '../../hooks/useCustomPresets'
import { BATCH_MAX_FILES } from '../../engine/batch-limits'
import { useT } from '../../i18n'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'

interface Props {
  params: ProcessingParams
  custom: CustomPresets
  /** 지금 설정과 같은 내 프리셋 */
  activeId: string | null
  /** 만드는 중에는 여러 장을 시작할 수 없다 */
  busy: boolean
  onCompare: () => void
  onBatch: () => void
  onCopyLink: () => void
  onReset: () => void
  onApply: (preset: SavedPreset) => void
  notify: (message: string) => void
  onError: (message: string) => void
}

function Row({ hint, children, ...rest }: { hint?: string; children: ReactNode; blocked?: boolean; onClick: () => void; dialog?: boolean }) {
  const { dialog, ...button } = rest
  return (
    <Button
      look="plain"
      aria-haspopup={dialog ? 'dialog' : undefined}
      className="flex min-h-[3.25rem] w-full items-center justify-between gap-3 border-b border-line text-left text-ink hover:bg-surface narrow:!px-0"
      {...button}
    >
      {children}
      {hint && <span className="text-right text-sm text-ink-body">{hint}</span>}
    </Button>
  )
}

export default function ToolsTab(p: Props) {
  const { custom, notify, onError } = p
  const t = useT()
  const [name, setName] = useState('')
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  const report = (ok: boolean, message?: string) => {
    if (!ok) onError(t.tools.saveFailed)
    else if (message) notify(message)
    return ok
  }

  const save = () => {
    const trimmed = name.trim()
    if (trimmed && report(custom.save(trimmed, p.params), t.tools.saved(trimmed))) setName('')
  }

  const finishRename = (commit: boolean) => {
    if (!renaming) return
    const { id } = renaming
    const next = renaming.name.trim()
    const before = custom.presets.find((x) => x.id === id)?.name
    setRenaming(null)
    if (commit && next && next !== before) report(custom.rename(id, next))
    // 입력 칸이 사라진 자리의 버튼으로 (다른 곳을 눌러 끝났으면 그대로 둔다)
    requestAnimationFrame(() => {
      if (document.activeElement === document.body)
        listRef.current?.querySelector<HTMLElement>(`[data-rename="${CSS.escape(id)}"]`)?.focus()
    })
  }

  const importFile = async (file: File) => {
    const n = await custom.importFile(file)
    if (n === null) onError(t.tools.importInvalid)
    else if (n === 'unsaved') onError(t.tools.saveFailed)
    else if (n === 0) onError(t.tools.importNone)
    else notify(t.tools.imported(n))
  }

  return (
    <div className="pb-4 text-ui">
      <Row onClick={p.onCompare} hint={t.tools.compareHint}>
        {t.tools.compare}
      </Row>
      <Row onClick={p.onBatch} hint={t.tools.batchHint(BATCH_MAX_FILES)} blocked={p.busy} dialog>
        {t.tools.batch}
      </Row>
      <Row onClick={p.onCopyLink} hint={t.tools.copyLinkHint}>
        {t.tools.copyLink}
      </Row>
      <Row onClick={p.onReset}>{t.tools.reset}</Row>

      <section aria-label={t.tools.presets} className="grid grid-cols-[minmax(0,1fr)] gap-2 px-3 pt-4 narrow:px-0">
        <h2 className="text-ink">{t.tools.presets}</h2>
        <p className="text-sm">{t.tools.presetsHint}</p>
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <input
            ref={nameRef}
            type="text"
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
            aria-label={t.tools.name}
            placeholder={t.tools.name}
            className="min-h-11 min-w-0 flex-1 basis-40 rounded border border-line-strong bg-bg px-3 text-ink placeholder:text-ink-body"
          />
          <Button look="outline" type="submit" blocked={!name.trim()}>
            {t.tools.savePreset}
          </Button>
        </form>

        {custom.presets.length > 0 && (
          <ul ref={listRef}>
            {custom.presets.map((preset, i) => (
              <li key={preset.id} className="flex items-center border-b border-line">
                {renaming?.id === preset.id ? (
                  <input
                    type="text"
                    autoFocus
                    value={renaming.name}
                    maxLength={40}
                    aria-label={t.tools.rename(preset.name)}
                    onChange={(e) => setRenaming({ id: preset.id, name: e.target.value })}
                    onBlur={() => finishRename(true)}
                    onKeyDown={(e) => {
                      // 한글을 조합하는 중의 Enter는 글자를 확정하는 키다
                      if (e.nativeEvent.isComposing) return
                      if (e.key === 'Enter') finishRename(true)
                      if (e.key === 'Escape') {
                        e.stopPropagation()
                        finishRename(false)
                      }
                    }}
                    className="min-h-11 min-w-0 flex-1 rounded border border-line-strong bg-bg px-3 text-ink"
                  />
                ) : (
                  <button
                    type="button"
                    aria-label={t.tools.use(preset.name)}
                    aria-pressed={p.activeId === preset.id}
                    onClick={() => p.onApply(preset)}
                    className="min-h-11 min-w-0 flex-1 cursor-pointer truncate text-left text-ink hover:underline aria-pressed:font-semibold"
                  >
                    {preset.name}
                  </button>
                )}
                <Button
                  look="plain"
                  data-rename={preset.id}
                  aria-label={t.tools.rename(preset.name)}
                  onClick={() => setRenaming({ id: preset.id, name: preset.name })}
                >
                  <Icon name="edit" />
                </Button>
                <Button
                  look="plain"
                  data-remove=""
                  aria-label={t.tools.remove(preset.name)}
                  onClick={() => {
                    if (!report(custom.remove(preset.id))) return
                    requestAnimationFrame(() => {
                      const rest = listRef.current?.querySelectorAll<HTMLElement>('[data-remove]')
                      ;(rest?.[Math.min(i, rest.length - 1)] ?? nameRef.current)?.focus()
                    })
                  }}
                >
                  <Icon name="close" />
                </Button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap gap-x-5">
          {custom.presets.length > 0 && (
            <Button look="link" onClick={custom.exportFile}>
              {t.tools.export}
            </Button>
          )}
          <Button look="link" onClick={() => fileRef.current?.click()}>
            {t.tools.import}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            tabIndex={-1}
            aria-label={t.tools.importLabel}
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void importFile(f)
              e.target.value = ''
            }}
          />
        </div>
      </section>
    </div>
  )
}
