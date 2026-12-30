import type { EffectOutcome } from '@shared/effects'
import type { Catalog, GameEntity } from '@shared/game/core'
import { onceSettled } from './settle'

export interface ActContext {
  world: string | null
  target: GameEntity
  outcome: EffectOutcome
  targetKey: string | null
  /** Who it acts on, by their token; null for a placed thing or no one. */
  token: string | null
  /** Who set it off, by their token; null when nobody did. */
  actor: string | null
  catalog: Catalog
  /** What an act rolls with: the same numbers again in runs that share their dice. */
  random: () => number
}

type Act = (data: Record<string, unknown>, ctx: ActContext) => string | null

const acts = new Map<string, Act>()

export function registerWorldAct(kind: string, act: Act): void {
  acts.set(kind, act)
}

/** An act that changes characters or the save by itself: it is done once whoever the effects hold is saved. */
export function registerSettledAct(kind: string, act: (data: Record<string, unknown>, ctx: ActContext, world: string) => string | null): void {
  registerWorldAct(kind, (data, ctx) => {
    const { world } = ctx
    if (!world) return 'This only happens in a world.'
    onceSettled((outcome) => {
      const line = act(data, { ...ctx, outcome }, world)
      if (line) outcome.lines.push(line)
    })
    return null
  })
}

export function worldAct(kind: string): Act | null {
  return acts.get(kind) ?? null
}

/** Whoever it acts on; on a placed thing, whoever used it. */
export const whoOf = (ctx: ActContext): string | null => ctx.token ?? ctx.actor
