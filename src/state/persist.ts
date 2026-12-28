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
  findPreset,
  lineVerOf,
  modernPreset,
} from '../constants/presets'
import { CANVAS_RATIOS } from '../engine/canvas'
import { supportsMp4 } from '../engine/mp4-dims'
import { parseScale } from '../utils/dpi'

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

const FORMATS = ['GIF', 'APNG', 'MP4', 'PNG_SEQ', 'SPRITE'] as const satisfies readonly OutputFormat[]

export function encodeSettings({ params: p, seed }: Settings): string {
  const q = new URLSearchParams({ v: '1' })
  for (const [k, key] of NUM_KEYS) q.set(k, String(p[key]))
  // 1이어도 항상 적는다 — 생략하면 calc가 생기기 전에 저장한 설정과 구분할 수 없다
  q.set('calc', String(p.calc))
  q.set('sty', p.style === 'smooth' ? 's' : 'j')
  // lo보다 앞에 둔다 — 링크는 lo까지 읽히면 떨림 값이 온전하다고 본다 (readLink)
  q.set('lv', String(p.lineVer))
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
  // 늘 맨 끝에, 여덟 자리로 적는다. 값은 일곱 자리까지라 0으로 시작하고, 짧으면 링크가 잘린 것이다 (readLink)
  q.set('seed', (seed >>> 0).toString(36).padStart(8, '0'))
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
  const lv = q.get('lv')
  if (lv === '1' || lv === '2') params.lineVer = lv === '2' ? 2 : 1
  const lo = q.get('lo')
  if (lo === '0' || lo === '1') params.lineOnly = lo === '1'
  const fmt = q.get('fmt')
  if (fmt && (FORMATS as readonly string[]).includes(fmt)) params.outputFormat = fmt as OutputFormat
  const os = parseScale(q.get('os'))
  if (os) params.outputScale = os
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

/**
 * calc나 lineVer가 생기기 전에 저장한 설정:
 * 기본 프리셋을 골라 둔 것이면 지금 값으로, 직접 조절한 값이면 예전 방식 그대로
 */
function restoreStored(saved: Partial<ProcessingParams>): ProcessingParams {
  const params: ProcessingParams = { ...DEFAULT_PARAMS, ...saved, calc: saved.calc ?? 1 }
  // lineVer 말고 모두 기본 프리셋과 같은가
  const preset = !saved.lineVer && findPreset({ ...params, lineVer: 2 })
  params.lineVer = preset ? 2 : lineVerOf(params.lineOnly, saved.lineVer)
  return saved.calc ? params : { ...params, ...modernPreset(params) }
}

/** 이 브라우저에서 쓸 수 있는 설정. MP4를 만들 수 없으면 GIF로 바꾼다 */
interface Usable extends Settings {
  mp4ToGif: boolean
}
function usable(params: ProcessingParams, seed: number): Usable {
  const mp4ToGif = params.outputFormat === 'MP4' && !supportsMp4()
  return { params: mp4ToGif ? { ...params, outputFormat: 'GIF' } : params, seed, mp4ToGif }
}

export function storedSettings(fallbackSeed = LINK_SEED): Usable | null {
  const saved = loadSettings()
  return saved && usable(restoreStored(saved.params), saved.seed ?? fallbackSeed)
}

/** tail: 떨림 값 뒤가 잘림, broken: 떨림 값이 빠짐, unreadable: 설정 링크이지만 읽을 수 없음 */
export type LinkProblem = 'tail' | 'broken' | 'unreadable'
export interface SettingsLink {
  /** 주소에 있던 그대로 (#v=…) */
  raw: string
  /** 적용할 설정. broken과 unreadable이면 없다 */
  settings: Settings | null
  problem: LinkProblem | null
  mp4ToGif: boolean
}

/** 링크의 무늬 값. 끝이 잘렸으면 null. 여덟 자리로 적기 전의 링크는 0으로 시작하지 않는다 */
function linkSeed(raw: string | null): number | null {
  const digits = /^[0-9a-z]*/i.exec(raw ?? '')![0]
  if (!digits || (digits[0] === '0' && digits.length < 8)) return null
  return parseInt(digits[0] === '0' ? digits.slice(0, 8) : digits, 36) >>> 0
}

/**
 * 주소의 설정 링크를 읽는다. 설정 링크가 아니면 null.
 * 빠진 값은 고정값으로 채워 받는 사람의 저장된 설정이 섞이지 않게 한다.
 * 떨림 값은 lo까지 차례로 적혀 있으므로 lo를 읽을 수 있으면 그 앞은 온전하다.
 */
export function readLink(hash: string): SettingsLink | null {
  if (!/^#v(=|%3d)/i.test(hash)) return null
  const read = decodeSettings(hash)
  if (read?.params.lineOnly === undefined) {
    return { raw: hash, settings: null, problem: read ? 'broken' : 'unreadable', mp4ToGif: false }
  }
  const seed = linkSeed(new URLSearchParams(hash.slice(1)).get('seed'))
  const lineVer = lineVerOf(read.params.lineOnly, read.params.lineVer)
  const { mp4ToGif, ...settings } = usable({ ...LINK_DEFAULTS, ...read.params, lineVer }, seed ?? LINK_SEED)
  return { raw: hash, settings, problem: seed === null ? 'tail' : null, mp4ToGif }
}

/** 읽을 수 있는 링크 > 저장된 설정 > 처음 설정(START_PARAMS) */
export function initialSettings(hash: string, fallbackSeed: number): Settings {
  const { params, seed } = readLink(hash)?.settings ??
    storedSettings(fallbackSeed) ?? { params: START_PARAMS, seed: fallbackSeed }
  return { params, seed }
}
