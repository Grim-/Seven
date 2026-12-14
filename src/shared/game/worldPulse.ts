import { formatAlmanacClock } from '../almanac'

export type WorldBeatCategory =
  | 'prop'
  | 'combat'
  | 'travel'
  | 'place'
  | 'dialogue'
  | 'faction'
  | 'flag'
  | 'world_event'

export interface WorldBeatActor {
  kind: 'sheet' | 'faction' | 'world'
  id: string
  name: string
}

export type WorldBeatOrigin =
  | { kind: 'user'; asSheet?: string | null }
  | { kind: 'agent'; agentId: string; agentName?: string; asSheet?: string | null }
  | { kind: 'storyboard'; boardId: string; boardTitle?: string; nodeId?: string }
  | { kind: 'world_sim'; eventId?: string }

/**
 * A single recorded Beat on a World's `WorldPulse`.
 * Carries both in-world attribution (`actor`) and metatextual attribution (`origin`),
 * a 1-line `summary` for lean turn digests, and full structured `details` pulled on demand via `world_pulse`.
 */
export interface WorldBeat {
  seq: number
  at: number
  worldTime?: number
  placeKey?: string
  regionKey?: string
  mapId?: string
  category: WorldBeatCategory
  actor: WorldBeatActor
  origin: WorldBeatOrigin
  summary: string
  details?: Record<string, unknown>
  notifyDm?: boolean
}

export interface WorldBeatInput {
  worldTime?: number
  placeKey?: string
  regionKey?: string
  mapId?: string
  category: WorldBeatCategory
  actor: WorldBeatActor
  origin: WorldBeatOrigin
  summary: string
  details?: Record<string, unknown>
  notifyDm?: boolean
}

export interface WorldPulseState {
  nextSeq: number
  beats: WorldBeat[]
}

export type WorldPulseScope = 'relevant' | 'place' | 'all' | 'off'

/**
 * User-editable presentation settings for how `WorldPulse` Beats and standalone Place Stages
 * are surfaced to an Agent in turn deltas (global default in Settings, overridable per World).
 */
export interface WorldPulseConfig {
  scope: WorldPulseScope
  maxBeats: number
  header: string
  lineTemplate: string
  overflowHint: string
  showStandaloneCue: boolean
  standaloneCue: string
}

export const DEFAULT_WORLD_PULSE_CONFIG: WorldPulseConfig = {
  scope: 'relevant',
  maxBeats: 8,
  header: '[WORLD PULSE — unread beats since your last turn]',
  lineTemplate: '[#{{seq}} · {{place}} · {{origin}} · {{summary}}]',
  overflowHint: '(+{{count}} more beats — call world_pulse to inspect)',
  showStandaloneCue: true,
  standaloneCue: 'Visual setting: {{placeName}} ({{placeRef}}, world: {{worldName}}) — already active on screen as scene dressing (standalone chat, not live world state)'
}

export const WORLD_PULSE_MAX_RETAINED_BEATS = 400

const VALID_CATEGORIES = new Set<string>([
  'prop',
  'combat',
  'travel',
  'place',
  'dialogue',
  'faction',
  'flag',
  'world_event'
])

const VALID_SCOPES = new Set<string>(['relevant', 'place', 'all', 'off'])

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

export function cleanWorldPulseConfig(raw: unknown): WorldPulseConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...DEFAULT_WORLD_PULSE_CONFIG }
  const r = raw as Record<string, unknown>
  const scope = VALID_SCOPES.has(str(r.scope)) ? (str(r.scope) as WorldPulseScope) : DEFAULT_WORLD_PULSE_CONFIG.scope
  const maxBeats =
    typeof r.maxBeats === 'number' && Number.isFinite(r.maxBeats)
      ? Math.max(1, Math.min(40, Math.round(r.maxBeats)))
      : DEFAULT_WORLD_PULSE_CONFIG.maxBeats
  return {
    scope,
    maxBeats,
    header: typeof r.header === 'string' ? r.header : DEFAULT_WORLD_PULSE_CONFIG.header,
    lineTemplate: typeof r.lineTemplate === 'string' ? r.lineTemplate : DEFAULT_WORLD_PULSE_CONFIG.lineTemplate,
    overflowHint: typeof r.overflowHint === 'string' ? r.overflowHint : DEFAULT_WORLD_PULSE_CONFIG.overflowHint,
    showStandaloneCue:
      typeof r.showStandaloneCue === 'boolean' ? r.showStandaloneCue : DEFAULT_WORLD_PULSE_CONFIG.showStandaloneCue,
    standaloneCue: typeof r.standaloneCue === 'string' ? r.standaloneCue : DEFAULT_WORLD_PULSE_CONFIG.standaloneCue
  }
}

export function cleanWorldBeat(raw: unknown): WorldBeat | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const seq = typeof r.seq === 'number' && Number.isFinite(r.seq) ? Math.max(1, Math.floor(r.seq)) : 0
  const summary = str(r.summary)
  if (!seq || !summary) return null
  const cat = str(r.category)
  const category: WorldBeatCategory = VALID_CATEGORIES.has(cat) ? (cat as WorldBeatCategory) : 'world_event'
  const rawActor = (r.actor && typeof r.actor === 'object' ? r.actor : {}) as Record<string, unknown>
  const actorKind =
    rawActor.kind === 'sheet' || rawActor.kind === 'faction' || rawActor.kind === 'world' ? rawActor.kind : 'world'
  const actor: WorldBeatActor = {
    kind: actorKind,
    id: str(rawActor.id) || 'world',
    name: str(rawActor.name) || 'World'
  }
  const rawOrigin = (r.origin && typeof r.origin === 'object' ? r.origin : {}) as Record<string, unknown>
  let origin: WorldBeatOrigin = { kind: 'world_sim' }
  if (rawOrigin.kind === 'user') {
    origin = { kind: 'user', ...(str(rawOrigin.asSheet) ? { asSheet: str(rawOrigin.asSheet) } : {}) }
  } else if (rawOrigin.kind === 'agent' && str(rawOrigin.agentId)) {
    origin = {
      kind: 'agent',
      agentId: str(rawOrigin.agentId),
      ...(str(rawOrigin.agentName) ? { agentName: str(rawOrigin.agentName) } : {}),
      ...(str(rawOrigin.asSheet) ? { asSheet: str(rawOrigin.asSheet) } : {})
    }
  } else if (rawOrigin.kind === 'storyboard' && str(rawOrigin.boardId)) {
    origin = {
      kind: 'storyboard',
      boardId: str(rawOrigin.boardId),
      ...(str(rawOrigin.boardTitle) ? { boardTitle: str(rawOrigin.boardTitle) } : {}),
      ...(str(rawOrigin.nodeId) ? { nodeId: str(rawOrigin.nodeId) } : {})
    }
  } else if (rawOrigin.kind === 'world_sim') {
    origin = { kind: 'world_sim', ...(str(rawOrigin.eventId) ? { eventId: str(rawOrigin.eventId) } : {}) }
  }
  const details =
    r.details && typeof r.details === 'object' && !Array.isArray(r.details)
      ? (r.details as Record<string, unknown>)
      : undefined
  return {
    seq,
    at: typeof r.at === 'number' && Number.isFinite(r.at) ? r.at : Date.now(),
    ...(typeof r.worldTime === 'number' && Number.isFinite(r.worldTime) ? { worldTime: Math.max(0, Math.floor(r.worldTime)) } : {}),
    ...(str(r.placeKey) ? { placeKey: str(r.placeKey) } : {}),
    ...(str(r.regionKey) ? { regionKey: str(r.regionKey) } : {}),
    ...(str(r.mapId) ? { mapId: str(r.mapId) } : {}),
    category,
    actor,
    origin,
    summary,
    ...(details ? { details } : {}),
    ...(r.notifyDm === true ? { notifyDm: true } : {})
  }
}

export function emptyWorldPulse(): WorldPulseState {
  return { nextSeq: 1, beats: [] }
}

export function cleanWorldPulseState(raw: unknown): WorldPulseState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyWorldPulse()
  const r = raw as Record<string, unknown>
  const beats = Array.isArray(r.beats)
    ? r.beats.map(cleanWorldBeat).filter((b): b is WorldBeat => b !== null)
    : []
  const maxSeq = beats.reduce((acc, b) => Math.max(acc, b.seq), 0)
  const nextSeq =
    typeof r.nextSeq === 'number' && Number.isFinite(r.nextSeq)
      ? Math.max(maxSeq + 1, Math.floor(r.nextSeq))
      : maxSeq + 1
  return { nextSeq, beats }
}

/**
 * Formats a Beat's metatextual attribution relative to the viewing agent so the agent immediately
 * distinguishes its own past actions (`you (as Kraz)`) from user actions, other agents, or world simulation.
 */
export function formatBeatOrigin(
  beat: Pick<WorldBeat, 'origin' | 'actor'>,
  viewerAgentId?: string | null
): string {
  const { origin, actor } = beat
  const roleSuffix = actor.kind === 'sheet' && actor.name ? ` (as ${actor.name})` : ''
  if (origin.kind === 'agent') {
    if (viewerAgentId && origin.agentId === viewerAgentId) {
      return `you${roleSuffix}`
    }
    const label = origin.agentName || 'another agent'
    return `${label}${roleSuffix}`
  }
  if (origin.kind === 'user') {
    return `user${roleSuffix}`
  }
  if (origin.kind === 'storyboard') {
    return origin.boardTitle ? `storyboard: ${origin.boardTitle}` : 'storyboard'
  }
  return actor.kind === 'faction' ? `world (${actor.name})` : 'world'
}

function fillTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? '')
}

export function renderStandaloneStageCue(
  placeName: string,
  config: WorldPulseConfig = DEFAULT_WORLD_PULSE_CONFIG,
  ctx?: { worldId?: string; worldName?: string; placeRef?: string }
): string | null {
  if (!config.showStandaloneCue || !config.standaloneCue.trim() || !placeName.trim()) return null
  return (
    fillTemplate(config.standaloneCue, {
      placeName: placeName.trim(),
      worldId: ctx?.worldId?.trim() ?? '',
      worldName: ctx?.worldName?.trim() || ctx?.worldId?.trim() || '',
      placeRef: ctx?.placeRef?.trim() ?? ''
    }).trim() || null
  )
}

/**
 * Filters and formats unread `WorldBeat`s using the user's `WorldPulseConfig` templates.
 * Zero hardcoded prompt prose — everything comes from `config`.
 */
export function renderWorldPulseDigest(
  unreadBeats: readonly WorldBeat[],
  config: WorldPulseConfig,
  opts: {
    viewerAgentId?: string | null
    currentPlaceKey?: string | null
    relevantActors?: readonly string[]
  } = {}
): { text: string; included: WorldBeat[]; omittedCount: number; fromSeq: number; toSeq: number } | null {
  if (config.scope === 'off' || unreadBeats.length === 0) return null

  const actorSet = new Set((opts.relevantActors ?? []).filter(Boolean))
  const scoped = unreadBeats.filter((b) => {
    if (config.scope === 'all') return true
    if (config.scope === 'place') {
      return Boolean(opts.currentPlaceKey && b.placeKey === opts.currentPlaceKey)
    }
    // 'relevant': current place, party/addressed actors, or world-level shifts
    if (b.category === 'world_event' || b.category === 'faction') return true
    if (opts.currentPlaceKey && b.placeKey === opts.currentPlaceKey) return true
    if (b.actor.kind === 'sheet' && actorSet.has(b.actor.id)) return true
    if (b.notifyDm) return true
    return false
  })

  if (scoped.length === 0) return null

  const cap = Math.max(1, config.maxBeats)
  const included = scoped.slice(-cap)
  const omittedCount = Math.max(0, scoped.length - included.length)
  const lines: string[] = []
  if (config.header.trim()) lines.push(config.header.trim())

  for (const beat of included) {
    const line = fillTemplate(config.lineTemplate, {
      seq: String(beat.seq),
      place: beat.placeKey ? `@place:${beat.placeKey}` : 'world',
      actor: beat.actor.name,
      origin: formatBeatOrigin(beat, opts.viewerAgentId),
      summary: beat.summary,
      category: beat.category,
      time: typeof beat.worldTime === 'number' ? formatAlmanacClock(beat.worldTime) : ''
    }).trim()
    if (line) lines.push(line)
  }

  if (omittedCount > 0 && config.overflowHint.trim()) {
    lines.push(fillTemplate(config.overflowHint, { count: String(omittedCount) }).trim())
  }

  return {
    text: lines.join('\n'),
    included,
    omittedCount,
    fromSeq: included[0].seq,
    toSeq: included[included.length - 1].seq
  }
}
