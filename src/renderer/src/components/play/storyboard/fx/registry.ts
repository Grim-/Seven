import type { CSSProperties } from 'react'
import type { StoryNode } from '@shared/game/storyboards'

export interface StageFxCover {
  /** Painted onto the covering sheet — a colour, a gradient, anything `background` takes. */
  background: string
  /** The sheet's resting state, out of the way of the scene. */
  open: CSSProperties
  /** The sheet's state at full cover, hiding the swap behind it. */
  covered: CSSProperties
}

export type StageFxGroup = 'fade' | 'camera' | 'wipe'

export interface StageFxDef {
  id: string
  label: string
  group?: StageFxGroup
  description: string
  /** How long it runs when the node doesn't set its own duration. */
  defaultMs: number
  easing?: string
  /** The stage content's style while the scene is away: already left, or not yet arrived. */
  away?: CSSProperties
  /** Optional sheet drawn over the whole stage while the scene changes. */
  cover?: StageFxCover
}

const defs: StageFxDef[] = []
const byId = new Map<string, StageFxDef>()

/** Each transition registers itself from its own file; `none` is always available. */
export function registerStageFx(def: StageFxDef): void {
  if (!byId.has(def.id)) defs.push(def)
  byId.set(def.id, def)
}

export function stageFxDefs(): readonly StageFxDef[] {
  return defs
}

export function stageFx(id: string | null | undefined): StageFxDef | null {
  return id ? (byId.get(id) ?? null) : null
}

export const DEFAULT_ENTER_FX = 'fade'
export const DEFAULT_EXIT_FX = 'none'

export function enterFxOf(node: StoryNode): StageFxDef | null {
  return stageFx(node.data.enterFx || DEFAULT_ENTER_FX)
}

export function exitFxOf(node: StoryNode): StageFxDef | null {
  return stageFx(node.data.exitFx || DEFAULT_EXIT_FX)
}

export function fxDuration(ms: number | undefined, def: StageFxDef | null): number {
  if (!def || (!def.away && !def.cover)) return 0
  return Math.max(0, ms ?? def.defaultMs)
}
