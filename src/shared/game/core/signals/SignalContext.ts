import type { EffectResult, ViewEvent } from '@shared/effects'

/** The run a signal happens in, travelling beside its payload: where world changes go, where results are collected, how deep the chain is. */
export interface SignalContext {
  view?: (event: ViewEvent) => void
  collect?: (result: EffectResult) => void
  chainDepth?: number
  actorSheet?: string | null
  linkPath?: string[]
  origin?: string
}
