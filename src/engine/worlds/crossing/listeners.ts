import type { EffectOutcome, EffectTargetRef, PlacedRef } from '@shared/effects'
import type { SignalDef } from '@shared/game/core'
import { OnArrive } from '@shared/game/signals/crossing/OnArrive'
import { OnBeforeCross } from '@shared/game/signals/crossing/OnBeforeCross'
import { OnCross } from '@shared/game/signals/crossing/OnCross'
import type { CrossingPayload } from '@shared/game/signals/payloads/CrossingPayload'
import { signalWith } from '../../effects/run'
import { placedThing } from '../../effects/placed'

/** One moment of a crossing being told to whatever listens. */
export interface CrossingNews {
  world: string
  signal: SignalDef<CrossingPayload>
  payload: CrossingPayload
  /** The placed thing gone through, when there is one. */
  thing: PlacedRef | null
  who: readonly string[]
  outcome: EffectOutcome
}

/** Something told of every crossing: it can change, hold or refuse one before it happens, and answer one after. */
export interface CrossingListener {
  id: string
  /** Lower is told first. */
  order: number
  /** Told again for each door a crossing is sent on through. */
  eachDoor?: boolean
  hear(news: CrossingNews): void
}

const listeners: CrossingListener[] = []

export function registerCrossingListener(listener: CrossingListener): () => void {
  listeners.push(listener)
  listeners.sort((a, b) => a.order - b.order)
  return () => void listeners.splice(listeners.indexOf(listener), 1)
}

export const crossingListeners = (): readonly CrossingListener[] => listeners

/** Sends the news to one thing or person, keeping what it answers with. */
function tell(news: CrossingNews, ref: EffectTargetRef): void {
  const said = signalWith(news.world, ref, news.signal, news.payload, { actorSheet: news.who[0] ?? null })
  news.outcome.results.push(...said.results)
  news.outcome.lines.push(...said.lines)
  news.outcome.view.push(...said.view)
}

const hears = (news: CrossingNews, ...signals: { id: string }[]): boolean => signals.some((s) => s.id === news.signal.id)

registerCrossingListener({
  id: 'thing',
  order: 0,
  eachDoor: true,
  hear: (news) => {
    if (news.thing && hears(news, OnBeforeCross, OnCross) && placedThing(news.world, news.thing.map, news.thing.id)) tell(news, { placed: news.thing })
  }
})

registerCrossingListener({
  id: 'people',
  order: 100,
  hear: (news) => {
    if (hears(news, OnBeforeCross, OnCross, OnArrive)) for (const who of news.who) tell(news, { sheet: who })
  }
})
