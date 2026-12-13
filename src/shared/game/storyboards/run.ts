import type { EffectTargetRef } from '../../effects'
import type { ZoneMoodPreset } from '../components/zone/ZoneAtmosphere'
import { cleanStoryboard } from './clean'
import type { Storyboard, StoryboardRunResult } from './types'

export type RunValue = string | number | boolean
export type RunStatus = 'running' | 'waiting' | 'done' | 'cancelled'
export type RunBranchStatus = 'pass' | 'fail'

/** Enough to find a run again: runs that belong to a save live in that save, the rest in their own file. */
export interface StoryboardRunRef {
  id: string
  saveId: string | null
}

/** What a run hands back when it stops: the run as it stands, plus its result when it finished. */
export interface StoryboardRunOutcome {
  run: StoryboardRunState
  result: StoryboardRunResult | null
}

/** Who started a run; the runner hands the result back to the receiver registered for `kind`. */
export interface RunCaller {
  kind: string
  ref?: string
  actorSheet?: string | null
  target?: EffectTargetRef | null
  linkPath?: string[]
  caster?: EffectTargetRef | null
}

/** One pushed control frame. `data` is plain JSON so a paused run can be written to disk. */
export interface RunFrame {
  kind: string
  nodeId: string
  data: Record<string, unknown>
}

/** Something a screen showing the run should play (audio, mood, VFX, toasts, effect view events). */
export interface RunCue {
  id: string
  kind: string
  data: Record<string, unknown>
}

export interface RunChatContext {
  agentId?: string
  style?: string
  attachRefs: string[]
  directorNotes: string[]
}

export interface RunMood {
  preset?: ZoneMoodPreset
  strength?: number
}

export interface StoryboardRunState {
  id: string
  storyboardId: string
  /** The board came inline (trigger, prop, NPC, event outcome) rather than from the storyboards store. */
  inline: boolean
  world: string
  saveId: string | null
  sessionId: string | null
  caller: RunCaller
  /** The board this run started on, as it was when it started. */
  root: Storyboard
  /** The board currently running (a sub-graph while inside one). */
  board: Storyboard
  nodeId: string | null
  frames: RunFrame[]
  vars: Record<string, RunValue>
  chronicle: string[]
  refs: string[]
  chatContext: RunChatContext
  shuffleBags: Record<string, string[]>
  mood: RunMood | null
  weather: string | null
  atmosphere?: StoryboardRunResult['atmosphere']
  cues: RunCue[]
  /** The open question this run is waiting on an agent to answer, if any. */
  agentRequestId?: string
  status: RunStatus
  /** Bumped on every node change so screens can tell a new beat from a re-render. */
  stepTick: number
  startedAt: number
  updatedAt: number
}

const STATUSES: readonly RunStatus[] = ['running', 'waiting', 'done', 'cancelled']

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
const isValue = (v: unknown): v is RunValue => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean'

function cleanVars(raw: unknown): Record<string, RunValue> {
  return Object.fromEntries(Object.entries(obj(raw)).filter((e): e is [string, RunValue] => isValue(e[1])))
}

function cleanTargetRef(raw: unknown): EffectTargetRef | null {
  const v = obj(raw)
  const placed = obj(v.placed)
  const ref: EffectTargetRef = {
    ...(str(v.sheet) ? { sheet: str(v.sheet) } : {}),
    ...(str(v.creature) ? { creature: str(v.creature) } : {}),
    ...(str(placed.map) && str(placed.id) ? { placed: { map: str(placed.map), id: str(placed.id) } } : {})
  }
  return Object.keys(ref).length ? ref : null
}

function cleanCaller(raw: unknown): RunCaller {
  const v = obj(raw)
  const target = cleanTargetRef(v.target)
  const caster = cleanTargetRef(v.caster)
  return {
    kind: str(v.kind) || 'unknown',
    ...(str(v.ref) ? { ref: str(v.ref) } : {}),
    ...(str(v.actorSheet) ? { actorSheet: str(v.actorSheet) } : {}),
    ...(target ? { target } : {}),
    ...(Array.isArray(v.linkPath) ? { linkPath: v.linkPath.map(String) } : {}),
    ...(caster ? { caster } : {})
  }
}

function cleanFrames(raw: unknown): RunFrame[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((f) => obj(f))
    .filter((f) => str(f.kind) && str(f.nodeId))
    .map((f) => ({ kind: str(f.kind), nodeId: str(f.nodeId), data: obj(f.data) }))
}

function cleanCues(raw: unknown): RunCue[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((c) => obj(c))
    .filter((c) => str(c.id) && str(c.kind))
    .map((c) => ({ id: str(c.id), kind: str(c.kind), data: obj(c.data) }))
}

export function cleanStoryboardRun(raw: unknown): StoryboardRunState | null {
  const v = obj(raw)
  const id = str(v.id)
  const world = str(v.world)
  const root = cleanStoryboard(v.root, world)
  const board = cleanStoryboard(v.board, world)
  if (!id || !root || !board) return null
  const chat = obj(v.chatContext)
  const mood = obj(v.mood)
  const status = STATUSES.find((s) => s === v.status) ?? 'waiting'
  return {
    id,
    storyboardId: str(v.storyboardId) || root.id,
    inline: v.inline === true,
    world,
    saveId: str(v.saveId) || null,
    sessionId: str(v.sessionId) || null,
    caller: cleanCaller(v.caller),
    root,
    board,
    nodeId: str(v.nodeId) || null,
    frames: cleanFrames(v.frames),
    vars: cleanVars(v.vars),
    chronicle: strs(v.chronicle),
    refs: strs(v.refs),
    chatContext: {
      ...(str(chat.agentId) ? { agentId: str(chat.agentId) } : {}),
      ...(str(chat.style) ? { style: str(chat.style) } : {}),
      attachRefs: strs(chat.attachRefs),
      directorNotes: strs(chat.directorNotes)
    },
    shuffleBags: Object.fromEntries(Object.entries(obj(v.shuffleBags)).map(([k, ids]) => [k, strs(ids)])),
    mood: v.mood ? { ...(str(mood.preset) ? { preset: str(mood.preset) as ZoneMoodPreset } : {}), ...(typeof mood.strength === 'number' ? { strength: mood.strength } : {}) } : null,
    weather: str(v.weather) || null,
    ...(v.atmosphere && typeof v.atmosphere === 'object' ? { atmosphere: v.atmosphere as StoryboardRunResult['atmosphere'] } : {}),
    cues: cleanCues(v.cues),
    ...(str(v.agentRequestId) ? { agentRequestId: str(v.agentRequestId) } : {}),
    status,
    stepTick: num(v.stepTick, 0),
    startedAt: num(v.startedAt, Date.now()),
    updatedAt: num(v.updatedAt, Date.now())
  }
}
