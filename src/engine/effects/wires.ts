import type { EffectOutcome, PlacedRef } from '@shared/effects'
import type { WireAct } from '@shared/game/wireActs'

export interface WireRun {
  actorSheet?: string
  outcome: EffectOutcome
  world: string
  at: PlacedRef
  act: WireAct
  incoming: string
  path: string[]
}

export type WireRunner = (run: WireRun) => string[]

const runners = new Map<string, WireRunner>()

export function registerWireRunner(type: string, runner: WireRunner): void {
  runners.set(type, runner)
}

export function wireRunner(type: string): WireRunner | null {
  return runners.get(type) ?? null
}
