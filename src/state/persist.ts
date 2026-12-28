/**
 * 설정 직렬화 — 공유 링크(#v=1&...)와 localStorage 저장에 같이 쓴다.
 * 서버·계정 없이 설정을 보존/공유하기 위한 것. 알 수 없는 값은 버리고 기본값을 쓴다.
 */

import type { CanvasRatio, OutputFormat, ProcessingParams } from '../types'
import {
  DEFAULT_PARAMS,
  LINE_SENSITIVITY_LIMITS,
  LINK_DEFAULTS,
  LINK_SEED,
  PADDING_LIMITS,
  PARAM_LIMITS,
  START_PARAMS,
  modernPreset,
} from '../constants/presets'
import { CANVAS_RATIOS } from '../engine/canvas'

export const SETTINGS_KEY = 'line-boil-studio-settings'

export interface Settings {
  params: ProcessingParams
  seed: number
}

type NumKey = 'frameCount' | 'fps' | 'strength' | 'scale' | 'blurRatio' | 'lineSensitivity' | 'padding'

/** 짧은 키 ↔ 파라미터 */
const NUM_KEYS: [string, NumKey, { min: number; max: number }][] = [
  ['f', 'frameCount', PARAM_LIMITS.frameCount],
  ['fps', 'fps', PARAM_LIMITS.fps],
  ['st', 'strength', PARAM_LIMITS.strength],
  ['sc', 'scale', PARAM_LIMITS.scale],
  ['bl', 'blurRatio', PARAM_LIMITS.blurRatio],
  ['ls', 'lineSensitivity', LINE_SENSITIVITY_LIMITS],
  ['pad', 'padding', PADDING_LIMITS],
]

const SCALES = ['1', '0.75', '0.5', '0.25', 'print300'] as const
const FORMATS = ['GIF', 'APNG', 'MP4', 'PNG_SEQ', 'SPRITE'] as const satisfies readonly OutputFormat[]

export function encodeSettings({ params: p, seed }: Settings): string {
  const q = new URLSearchParams({ v: '1' })
  for (const [k, key] of NUM_KEYS) q.set(k, String(p[key]))
  // 1이어도 항상 적는다 — 생략하면 calc가 생기기 전에 저장한 설정과 구분할 수 없다
  q.set('calc', String(p.calc))
  q.set('sty', p.style === 'smooth' ? 's' : 'j')
  q.set('lo', p.lineOnly ? '1' : '0')
  q.set('fmt', p.outputFormat)
  q.set('os', String(p.outputScale))
  q.set('bg', p.background === 'transparent' ? 't' : p.background === 'color' ? 'c' : 'w')
  q.set('bgc', p.backgroundColor.replace('#', ''))
  q.set('cr', p.canvasRatio)
  q.set('cf', p.canvasFit === 'crop' ? 'c' : 'p')
  q.set('cs', p.canvasSize === 'image' ? 'i' : 's')
  q.set('ac', p.apngCompact ? '1' : '0')
  q.set('sl', p.spriteLayout === 'row' ? 'r' : 'g')
  q.set('seed', (seed >>> 0).toString(36))
  return q.toString()
}

/** 유효한 값만 골라 반환 (없거나 잘못된 값은 생략) */
export function decodeSettings(str: string): { params: Partial<ProcessingParams>; seed?: number } | null {
  const q = new URLSearchParams(str.replace(/^#/, ''))
  if (q.get('v') !== '1') return null
  const params: Partial<ProcessingParams> = {}
  for (const [k, key, { min, max }] of NUM_KEYS) {
    const raw = q.get(k)
    const v = raw === null ? NaN : Number(raw)
    if (Number.isFinite(v)) params[key] = Math.min(max, Math.max(min, v))
  }
  const calc = q.get('calc')
  if (calc === '1' || calc === '2') params.calc = calc === '2' ? 2 : 1
  const sty = q.get('sty')
  if (sty === 's' || sty === 'j') params.style = sty === 's' ? 'smooth' : 'jitter'
  const lo = q.get('lo')
  if (lo === '0' || lo === '1') params.lineOnly = lo === '1'
  const fmt = q.get('fmt')
  if (fmt && (FORMATS as readonly string[]).includes(fmt)) params.outputFormat = fmt as OutputFormat
  const os = q.get('os') as (typeof SCALES)[number] | null
  if (os && SCALES.includes(os)) params.outputScale = os === 'print300' ? 'print300' : (Number(os) as 1)
  const bg = q.get('bg')
  if (bg === 't' || bg === 'w' || bg === 'c')
    params.background = bg === 't' ? 'transparent' : bg === 'c' ? 'color' : 'white'
  const bgc = q.get('bgc')
  if (bgc && /^[0-9a-f]{6}$/i.test(bgc)) params.backgroundColor = `#${bgc.toLowerCase()}`
  const cr = q.get('cr')
  if (cr && (CANVAS_RATIOS as readonly string[]).includes(cr)) params.canvasRatio = cr as CanvasRatio
  const cf = q.get('cf')
  if (cf === 'p' || cf === 'c') params.canvasFit = cf === 'c' ? 'crop' : 'pad'
  const cs = q.get('cs')
  if (cs === 's' || cs === 'i') params.canvasSize = cs === 'i' ? 'image' : 'sns'
  const ac = q.get('ac')
  if (ac === '0' || ac === '1') params.apngCompact = ac === '1'
  const sl = q.get('sl')
  if (sl === 'g' || sl === 'r') params.spriteLayout = sl === 'r' ? 'row' : 'grid'
  const seedRaw = q.get('seed')
  const seed = seedRaw ? parseInt(seedRaw, 36) : NaN
  return { params, seed: Number.isFinite(seed) ? seed >>> 0 : undefined }
}

export function shareUrl(settings: Settings, loc: Location = window.location): string {
  return `${loc.origin}${loc.pathname}#${encodeSettings(settings)}`
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, encodeSettings(settings))
  } catch {
    // 저장 공간이 없거나 막힌 경우 무시
  }
}

export function loadSettings(): ReturnType<typeof decodeSettings> {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    return raw ? decodeSettings(raw) : null
  } catch {
    return null
  }
}

/** calc가 생기기 전에 저장한 설정: 예전 기본 프리셋이면 지금 값으로, 직접 조절한 값이면 예전 계산 그대로 */
function restoreStored(saved: Partial<ProcessingParams>): ProcessingParams {
  if (saved.calc) return { ...DEFAULT_PARAMS, ...saved }
  const old: ProcessingParams = { ...DEFAULT_PARAMS, ...saved, calc: 1 }
  return { ...old, ...modernPreset(old) }
}

/**
 * 링크가 있으면 링크만 쓴다. 빠진 값은 고정값으로 채워 받는 사람의 저장된 설정이 섞이지 않게 한다.
 * 링크가 없으면 저장된 설정, 그것도 없으면 처음 설정(START_PARAMS).
 */
export function initialSettings(hash: string, fallbackSeed: number): Settings & { fromLink: boolean } {
  const linked = decodeSettings(hash)
  if (linked) return { params: { ...LINK_DEFAULTS, ...linked.params }, seed: linked.seed ?? LINK_SEED, fromLink: true }
  const stored = loadSettings()
  return {
    params: stored ? restoreStored(stored.params) : START_PARAMS,
    seed: stored?.seed ?? fallbackSeed,
    fromLink: false,
  }
}
