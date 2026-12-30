import type { ComponentRecord } from './game/core/Component'
import type { ComponentDef } from './game/core/registry'

export interface EffectResult {
  effect: string
  target: string | null
  values: Record<string, number | string | boolean>
  line: string
}

export interface ViewEvent {
  kind: string
  data: Record<string, unknown>
  target?: string | null
  entity?: string | null
}

/** A thing a chat now speaks as: what it is, and the character sheet that voices it, if any. */
export interface VoicedThing {
  whatYouAre: string
  voice: string | null
}

export interface PlacedRef {
  map: string
  id: string
}

export interface EffectTargetRef {
  sheet?: string
  creature?: string
  placed?: PlacedRef
}

const PLACED = 'placed:'

export const placedKey = (at: PlacedRef): string => `${PLACED}${at.map}:${at.id}`

/** The placed thing a `placedKey` names, else null. */
export function placedRefOf(key: string): PlacedRef | null {
  const rest = key.startsWith(PLACED) ? key.slice(PLACED.length) : ''
  const at = rest.indexOf(':')
  return at > 0 ? { map: rest.slice(0, at), id: rest.slice(at + 1) } : null
}

/** Anything in play by one id, as a Logic Board holds it: a character's sheet, NPC or creature id, or a placed thing's `placedKey`. */
export function thingRefOf(id: string): EffectTargetRef {
  const placed = placedRefOf(id)
  return placed ? { placed } : { sheet: id }
}

/** The one id of anything in play, which `thingRefOf` reads back. */
export function thingIdOf(ref: EffectTargetRef): string {
  return ref.placed ? placedKey(ref.placed) : (ref.sheet ?? ref.creature ?? '')
}

export function effectTargetKey(ref: EffectTargetRef | null): string | null {
  if (!ref) return null
  if (ref.sheet) return `sheet:${ref.sheet}`
  if (ref.creature) return `creature:${ref.creature}`
  if (ref.placed) return placedKey(ref.placed)
  return null
}

export interface EffectRun {
  actorSheet?: string
  linkPath?: string[]
  action?: string
  pieces?: ComponentRecord[]
  defs?: ComponentDef[]
  dry?: boolean
  event?: string
  /** Events the pieces may send whose sending the caller wants to know of (`EffectOutcome.heard`). */
  hears?: readonly string[]
  /** Runs given the same seed roll the same dice, whoever they are done to. Left out, every run rolls its own. */
  diceSeed?: string
  user: EffectTargetRef | null
  target: EffectTargetRef | null
  world: string | null
}

export interface EffectOutcome {
  results: EffectResult[]
  lines: string[]
  view: ViewEvent[]
  /** Which of the events asked after (`EffectRun.hears`) were sent, each once. */
  heard?: string[]
}
