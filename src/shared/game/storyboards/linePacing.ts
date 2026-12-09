import type { StageTextLayout } from './stageElements'
import type { StoryDialogueLine, StoryNodeData } from './types'

/** How a dialogue line's text arrives on stage. */
export type StageRevealMode = 'typewriter' | 'word' | 'whisper' | 'fade' | 'slam' | 'instant'

export interface StageTextReveal {
  mode: StageRevealMode
  /** Per character (typewriter, whisper), per word (word) or the whole fade (fade), in ms. */
  speedMs?: number
  /** Extra hold after `. ! ? …` while revealing, in ms. */
  punctuationPauseMs?: number
}

export interface StageRevealModeDef {
  id: StageRevealMode
  label: string
  tip: string
  /** What `speedMs` steps over; `none` means it has no speed. */
  unit: 'char' | 'word' | 'whole' | 'none'
  defaultSpeedMs: number
  minSpeedMs: number
  maxSpeedMs: number
}

export const STAGE_REVEAL_MODES: readonly StageRevealModeDef[] = [
  { id: 'typewriter', label: 'Typewriter', tip: 'Letter by letter', unit: 'char', defaultSpeedMs: 18, minSpeedMs: 4, maxSpeedMs: 200 },
  { id: 'word', label: 'Word', tip: 'Word by word', unit: 'word', defaultSpeedMs: 110, minSpeedMs: 30, maxSpeedMs: 800 },
  { id: 'whisper', label: 'Whisper', tip: 'Slow, soft letter by letter', unit: 'char', defaultSpeedMs: 48, minSpeedMs: 10, maxSpeedMs: 300 },
  { id: 'fade', label: 'Fade', tip: 'Whole line fades in', unit: 'whole', defaultSpeedMs: 700, minSpeedMs: 100, maxSpeedMs: 4000 },
  { id: 'slam', label: 'Slam', tip: 'Instant, with a punch', unit: 'none', defaultSpeedMs: 0, minSpeedMs: 0, maxSpeedMs: 0 },
  { id: 'instant', label: 'Instant', tip: 'All at once', unit: 'none', defaultSpeedMs: 0, minSpeedMs: 0, maxSpeedMs: 0 }
]

const MODE_BY_ID = new Map(STAGE_REVEAL_MODES.map((m) => [m.id, m]))

export function stageRevealMode(id: StageRevealMode | undefined | null): StageRevealModeDef {
  return (id && MODE_BY_ID.get(id)) || MODE_BY_ID.get('instant')!
}

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n))

export function cleanStageTextReveal(raw: unknown): StageTextReveal | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const v = raw as Record<string, unknown>
  const def = typeof v.mode === 'string' ? MODE_BY_ID.get(v.mode as StageRevealMode) : undefined
  if (!def) return undefined
  const speedMs =
    def.unit !== 'none' && typeof v.speedMs === 'number' && Number.isFinite(v.speedMs)
      ? Math.round(clamp(v.speedMs, def.minSpeedMs, def.maxSpeedMs))
      : undefined
  const punctuationPauseMs =
    typeof v.punctuationPauseMs === 'number' && Number.isFinite(v.punctuationPauseMs) && v.punctuationPauseMs > 0
      ? Math.round(clamp(v.punctuationPauseMs, 0, 2000))
      : undefined
  return {
    mode: def.id,
    ...(speedMs !== undefined ? { speedMs } : {}),
    ...(punctuationPauseMs !== undefined ? { punctuationPauseMs } : {})
  }
}

/** A scene's default reveal: its own `reveal`, else the older `typewriter` switch, else instant. */
export function sceneReveal(data: Pick<StoryNodeData, 'reveal' | 'typewriter' | 'typeSpeedMs'>): StageTextReveal {
  if (data.reveal) return data.reveal
  if (data.typewriter) return { mode: 'typewriter', ...(data.typeSpeedMs ? { speedMs: data.typeSpeedMs } : {}) }
  return { mode: 'instant' }
}

/** Node patch for scene-level look/pacing edits; setting `reveal` retires the older `typewriter` switch. */
export function sceneRevealPatch(p: {
  reveal?: StageTextReveal
  autoAdvanceMs?: number
  textLayout?: StageTextLayout
}): Partial<StoryNodeData> {
  return {
    ...('textLayout' in p ? { textLayout: p.textLayout } : {}),
    ...('reveal' in p ? { reveal: p.reveal, typewriter: undefined, typeSpeedMs: undefined } : {}),
    ...('autoAdvanceMs' in p ? { autoAdvanceMs: p.autoAdvanceMs || undefined } : {})
  }
}

export interface ResolvedLinePacing {
  reveal: StageTextReveal
  /** True when the line sets its own reveal instead of following the scene. */
  revealIsOwn: boolean
  pauseBeforeMs: number
  /** 0 waits for the player. */
  autoAdvanceMs: number
  autoAdvanceIsOwn: boolean
  /** 1–99: the line is cut off at this share of its text and the next line cuts in. */
  interruptAtPct: number | null
}

export function resolveLinePacing(
  data: Pick<StoryNodeData, 'reveal' | 'typewriter' | 'typeSpeedMs' | 'autoAdvanceMs'>,
  line: Pick<StoryDialogueLine, 'reveal' | 'pauseBeforeMs' | 'autoAdvanceMs' | 'interruptAtPct'> | null | undefined
): ResolvedLinePacing {
  return {
    reveal: line?.reveal ?? sceneReveal(data),
    revealIsOwn: Boolean(line?.reveal),
    pauseBeforeMs: Math.max(0, line?.pauseBeforeMs ?? 0),
    autoAdvanceMs: Math.max(0, line?.autoAdvanceMs ?? data.autoAdvanceMs ?? 0),
    autoAdvanceIsOwn: line?.autoAdvanceMs !== undefined,
    interruptAtPct: line?.interruptAtPct && line.interruptAtPct > 0 && line.interruptAtPct < 100 ? line.interruptAtPct : null
  }
}

/** One piece of revealable prose: visible text, a zero-width markdown marker, or an atomic link/var token. */
interface RevealToken {
  text: string
  /** Markdown emphasis marker toggled by this token (`**`, `*`, `~~`, `` ` ``), zero visible width. */
  marker?: string
  /** Ends a sentence or clause (punctuation pause applies after it). */
  stop?: boolean
  /** Whitespace (word reveal steps between these). */
  space?: boolean
}

const ATOMIC = /^(\[[^\]\n]*\]\([^)\n]*\)|\{\{[^}\n]*\}\}|@[a-z_]+:[^\s,.;!?)\]]+)/i
const MARKERS = ['**', '~~', '*', '`'] as const

function tokenize(text: string): RevealToken[] {
  const out: RevealToken[] = []
  let i = 0
  while (i < text.length) {
    const rest = text.slice(i)
    const atom = ATOMIC.exec(rest)
    if (atom) {
      out.push({ text: atom[0] })
      i += atom[0].length
      continue
    }
    const marker = MARKERS.find((m) => rest.startsWith(m))
    if (marker) {
      out.push({ text: marker, marker })
      i += marker.length
      continue
    }
    const ch = text[i]
    out.push({ text: ch, ...(/[.!?…]/.test(ch) ? { stop: true } : {}), ...(/\s/.test(ch) ? { space: true } : {}) })
    i += 1
  }
  return out
}

export interface RevealPlan {
  tokens: readonly RevealToken[]
  /** Index into `tokens` of every visible unit, in order. */
  units: readonly number[]
}

export function planReveal(text: string): RevealPlan {
  const tokens = tokenize(text)
  const units: number[] = []
  tokens.forEach((t, idx) => {
    if (!t.marker) units.push(idx)
  })
  return { tokens, units }
}

/** Markdown for the first `count` visible units, with any open emphasis closed so it never renders broken. */
export function revealSlice(plan: RevealPlan, count: number): string {
  if (count >= plan.units.length) return plan.tokens.map((t) => t.text).join('')
  if (count <= 0) return ''
  const lastToken = plan.units[count - 1]
  const open: string[] = []
  let out = ''
  for (let i = 0; i <= lastToken; i += 1) {
    const t = plan.tokens[i]
    out += t.text
    if (t.marker) {
      if (open[open.length - 1] === t.marker) open.pop()
      else open.push(t.marker)
    }
  }
  for (let i = open.length - 1; i >= 0; i -= 1) out += open[i]
  return out
}

/** Next unit count when stepping one word forward from `count`. */
export function nextWordCount(plan: RevealPlan, count: number): number {
  let n = count
  while (n < plan.units.length && plan.tokens[plan.units[n]].space) n += 1
  while (n < plan.units.length && !plan.tokens[plan.units[n]].space) n += 1
  return Math.max(count + 1, n)
}

/** Whether the unit just revealed (count - 1) ends a sentence. */
export function revealEndsSentence(plan: RevealPlan, count: number): boolean {
  const idx = plan.units[count - 1]
  return idx !== undefined && Boolean(plan.tokens[idx]?.stop)
}
