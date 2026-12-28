/** 내 프리셋 — 저장, 이름 바꾸기, 지우기, 파일로 내보내기·가져오기 */

import { useCallback, useState } from 'react'
import type { PresetParams, SavedPreset } from '../types'
import { pickPresetParams } from '../constants/presets'
import { loadCustomPresets, sanitizePresets, saveCustomPresets } from '../state/presets'
import { downloadBlob } from '../utils/download'

const EXPORT_APP = 'line-boil-studio'

function readText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error)
    r.readAsText(file)
  })
}

const newId = () => `preset_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`

export interface CustomPresets {
  presets: SavedPreset[]
  /** 브라우저에 저장하지 못했으면 false */
  save: (name: string, params: PresetParams) => boolean
  rename: (id: string, name: string) => boolean
  remove: (id: string) => boolean
  exportFile: () => void
  /** 가져온 개수. 파일을 읽을 수 없으면 null, 저장하지 못했으면 'unsaved' */
  importFile: (file: File) => Promise<number | null | 'unsaved'>
}

export function useCustomPresets(): CustomPresets {
  const [presets, setPresets] = useState<SavedPreset[]>(loadCustomPresets)

  const commit = useCallback((next: SavedPreset[]) => {
    try {
      saveCustomPresets(next)
    } catch {
      return false
    }
    setPresets(next)
    return true
  }, [])

  return {
    presets,
    save: (name, params) =>
      commit([
        ...presets,
        { id: newId(), name: name.trim().slice(0, 40), params: pickPresetParams(params), createdAt: Date.now() },
      ]),
    rename: (id, name) => commit(presets.map((p) => (p.id === id ? { ...p, name: name.trim().slice(0, 40) } : p))),
    remove: (id) => commit(presets.filter((p) => p.id !== id)),
    exportFile: () => {
      const json = JSON.stringify({ app: EXPORT_APP, version: 2, presets }, null, 2)
      downloadBlob(new Blob([json], { type: 'application/json' }), 'line-boil-presets.json')
    },
    importFile: async (file) => {
      let incoming: SavedPreset[]
      try {
        const data = JSON.parse(await readText(file))
        incoming = sanitizePresets(Array.isArray(data) ? data : data?.presets)
      } catch {
        return null
      }
      if (incoming.length === 0) return 0
      // 같은 id는 새 id로 — 이미 있는 프리셋을 덮어쓰지 않는다
      const ids = new Set(presets.map((p) => p.id))
      return commit([...presets, ...incoming.map((p) => (ids.has(p.id) ? { ...p, id: newId() } : p))])
        ? incoming.length
        : 'unsaved'
    },
  }
}
