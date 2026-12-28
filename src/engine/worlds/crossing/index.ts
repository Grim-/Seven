import { randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { placedKey, type EffectOutcome, type PlacedRef } from '@shared/effects'
import { beingOf, BeingError } from '@shared/game/beings'
import type { SignalDef } from '@shared/game/core'
import { CrossingError, whereIs, type Crossed, type Crossing, type CrossingEnd, type DestinationRecord, type Held } from '@shared/game/crossing'
import { partyMembers, type GameSave } from '@shared/game/save'
import { OnArrive } from '@shared/game/signals/crossing/OnArrive'
import { OnBeforeCross } from '@shared/game/signals/crossing/OnBeforeCross'
import { OnCross } from '@shared/game/signals/crossing/OnCross'
import { BeforeCrossPayload } from '@shared/game/signals/payloads/BeforeCrossPayload'
import { CrossingPayload } from '@shared/game/signals/payloads/CrossingPayload'
import type { WorldSpot } from '@shared/maps'
import { npcActorId, splitNpcRef } from '@shared/worldNpcs'
import { findSheet } from '../../library/sheets'
import { noteFailure } from '../../util/report'
import { activeBattleOf, assertOutOfCombat } from '../battleGate'
import { npcs } from '../npcs'
import { bring } from '../party'
import { saveInPlay } from '../playLayer'
import { saves } from '../saves'
import { wakeSpawners } from '../spawners'
import { WorldError, worlds } from '../store'
import { advanceWorldTime } from '../time'
import { recordWorldBeat } from '../worldPulse'
import { crossingListeners, type CrossingListener } from './listeners'
import { moved } from './moved'
import { planCrossing, type CrossingPlan } from './plan'
import { remember } from './undo'

export { registerCrossingListener, type CrossingListener, type CrossingNews } from './listeners'
export { takeBackCrossing } from './undo'

export interface CrossOptions {
  /** The save they are in; left out, the one in play. */
  save?: string
  /** They stand side by side where they arrive. */
  spread?: boolean
  /** Anything else that changes with it, in the same write. */
  also?: (save: GameSave) => GameSave
  /** Whoever asked has no screen (a board, an agent): `ended` is sent for Play to follow them and show what there is to see. */
  show?: boolean
}

/** A crossing on its way: asked for, being heard, perhaps held. */
interface Passing {
  id: string
  world: string
  save: string
  crossing: Crossing
  options: CrossOptions
  who: string[]
  from: Map<string, WorldSpot | null>
  payload: BeforeCrossPayload
  /** What is still to be told, in order. */
  toHear: { listener: CrossingListener; thing: PlacedRef | null }[]
  /** Where this has led so far, each named once: coming to the same one again is going round in a circle. */
  chain: Map<string, string>
  outcome: EffectOutcome
}

interface Waiting {
  passing: Passing
  ended: Promise<CrossingEnd>
  end: (end: CrossingEnd) => void
}

/** How a crossing ended that whoever asked for it can't show. */
export interface CrossingEnded {
  world: string
  by: string
  end: CrossingEnd
}

/** Emits `ended` with a `CrossingEnded` when a held crossing goes on or is refused, and for each one asked for with `show`. */
export const crossings = new EventEmitter()

const held = new Map<string, Waiting>()
/** Those being told about right now: nothing told can send the same people somewhere else at the same time. */
const beingHeard = new Set<string>()
/** What the crossing being told about has gone through, carried into any it sets off. */
let chainNow: ReadonlyMap<string, string> = new Map()

const chainKey = (to: DestinationRecord, thing: PlacedRef | null): string => (thing ? placedKey(thing) : JSON.stringify(to))

/** The id a save keeps someone under, for any way of naming them. */
function personIn(world: string, save: GameSave, ref: string): string {
  if (beingOf(save, ref) || whereIs(save, ref)) return ref
  const found = findSheet(ref, world)
  if (!found) throw new WorldError(`There is no "${ref}" in this game.`)
  const npc = splitNpcRef(found)
  return npc ? npcActorId(world, npc.id) : found
}

function requireFree(save: GameSave, who: readonly string[]): void {
  const battle = activeBattleOf(save)
  if (!battle) return
  const fighting = new Set([...partyMembers(save), ...battle.queue.map((p) => p.id)])
  if (who.some((id) => fighting.has(id))) assertOutOfCombat(save, 'go anywhere')
}

/** A refusal, in the words of whatever refused, as an error for whoever asked. */
const refusal = (err: unknown): unknown => (err instanceof CrossingError || err instanceof BeingError ? new WorldError(err.message) : err)

/**
 * Moves people from wherever they are to somewhere else, the one way anyone goes anywhere without walking there.
 *
 * It is planned first, then told to everything listening, which may stop it, change it or have them wait. Then the time
 * passes and everyone moves in one change to the save. Throws when they can't go: nobody has moved.
 */
export function crossTo(world: string, crossing: Crossing, options: CrossOptions = {}): Crossed | Held {
  const save = options.save ? saves.get(options.save) : saveInPlay(world, true)
  if (!save) throw new WorldError('No active save in play.')
  const who = [...new Set(crossing.who.map((ref) => personIn(world, save, ref)))]
  if (!who.length) throw new WorldError('There is nobody to go.')
  requireFree(save, who)
  if (who.some((id) => beingHeard.has(id))) throw new WorldError('They are already on their way somewhere.')
  for (const waiting of [...held.values()]) if (waiting.passing.save === save.id && waiting.passing.who.some((id) => who.includes(id))) drop(waiting, 'They went somewhere else instead.')
  try {
    const plan = planCrossing(world, save, crossing.to, who, { ...crossing, ...options })
    const thing = plan.thing ?? crossing.thing ?? null
    const passing: Passing = {
      id: randomUUID(),
      world,
      save: save.id,
      crossing,
      options,
      who,
      from: new Map(who.map((id) => [id, whereIs(save, id)])),
      payload: BeforeCrossPayload.of({ who: [...who], from: whereIs(save, who[0])?.map ?? null, to: crossing.to, by: crossing.by, seconds: plan.seconds }),
      toHear: crossingListeners().map((listener) => ({ listener, thing })),
      chain: new Map(chainNow),
      outcome: { results: [], lines: [], view: [] }
    }
    link(passing, crossing.to, thing, plan.words)
    const went = proceed(passing)
    if (options.show && went.state === 'crossed') announce(passing, went)
    return went
  } catch (err) {
    throw refusal(err)
  }
}

/** Adds where they are going to the chain; the same way twice is a circle. */
function link(passing: Passing, to: DestinationRecord, thing: PlacedRef | null, words: string): void {
  const key = chainKey(to, thing)
  if (passing.chain.has(key)) throw new CrossingError(`The way goes round in a circle: ${[...passing.chain.values(), words].join(', then ')}.`)
  passing.chain.set(key, words)
}

/** Tells one listener. One that breaks is reported and passed over: a faulty reaction doesn't lock a door. */
function tell(passing: Passing, signal: SignalDef<never>, payload: CrossingPayload, listener: CrossingListener, thing: PlacedRef | null): void {
  const who = [...payload.who]
  const outer = chainNow
  chainNow = passing.chain
  try {
    listener.hear({ world: passing.world, signal: signal as unknown as SignalDef<CrossingPayload>, payload, thing, who, outcome: passing.outcome })
  } catch (err) {
    noteFailure(err, 'play', `Could not finish what ${listener.id} does about "${passing.crossing.by}"`)
  } finally {
    chainNow = outer
  }
}

function proceed(passing: Passing): Crossed | Held {
  const { payload } = passing
  for (let next = passing.toHear.shift(); next; next = passing.toHear.shift()) {
    const { to } = payload
    for (const id of passing.who) beingHeard.add(id)
    try {
      tell(passing, OnBeforeCross as SignalDef<never>, payload, next.listener, next.thing)
    } finally {
      for (const id of passing.who) beingHeard.delete(id)
    }
    if (payload.refused !== null) throw new CrossingError(payload.refused)
    if (payload.to !== to) redirected(passing)
    if (payload.waiting) return hold(passing)
  }
  return finish(passing)
}

/** Sent somewhere else: when that is through another door, that door is told too. */
function redirected(passing: Passing): void {
  const plan = planNow(passing, saves.get(passing.save), passing.payload.who)
  link(passing, passing.payload.to, plan.thing, plan.words)
  passing.payload.seconds = plan.seconds
  if (plan.thing) passing.toHear.unshift(...crossingListeners().filter((l) => l.eachDoor).map((listener) => ({ listener, thing: plan.thing })))
}

const planNow = (passing: Passing, save: GameSave, who: readonly string[]): CrossingPlan =>
  planCrossing(passing.world, save, passing.payload.to, who, { seconds: passing.crossing.seconds, spread: passing.options.spread })

function hold(passing: Passing): Held {
  let end: Waiting['end'] = () => undefined
  const ended = new Promise<CrossingEnd>((resolve) => (end = resolve))
  const waiting: Waiting = { passing, ended, end }
  held.set(passing.id, waiting)
  passing.payload.onReleased(() => resume(waiting))
  return { state: 'held', id: passing.id }
}

function resume(waiting: Waiting): void {
  const { passing } = waiting
  if (held.get(passing.id) !== waiting) return
  held.delete(passing.id)
  try {
    const save = saves.get(passing.save)
    requireFree(save, passing.who)
    if (passing.who.some((id) => JSON.stringify(whereIs(save, id)) !== JSON.stringify(passing.from.get(id)))) throw new CrossingError('They walked away.')
    if (passing.payload.refused !== null) throw new CrossingError(passing.payload.refused)
    const next = proceed(passing)
    // Something further along may have them wait again; that wait answers for this one too.
    if (next.state === 'held') void held.get(next.id)?.ended.then(waiting.end)
    else letGo(waiting, next)
  } catch (err) {
    const why = refusal(err)
    if (!(why instanceof WorldError)) noteFailure(err, 'play', `Could not finish "${passing.crossing.by}"`)
    letGo(waiting, { state: 'refused', reason: why instanceof Error ? why.message : String(why) })
  }
}

/** Whoever asked has gone on with something else by now, so how it ended is told to anyone listening. */
function letGo(waiting: Waiting, end: CrossingEnd): void {
  waiting.end(end)
  announce(waiting.passing, end)
}

const announce = ({ world, crossing }: Passing, end: CrossingEnd): void => void crossings.emit('ended', { world, by: crossing.by, end } satisfies CrossingEnded)

function drop(waiting: Waiting, reason: string): void {
  held.delete(waiting.passing.id)
  waiting.end({ state: 'refused', reason })
}

/** How a held crossing ends; null when none waits under that id. */
export const crossingEnd = (id: string): Promise<CrossingEnd> | null => held.get(id)?.ended ?? null

/** Lets go of every crossing waiting in a world: nobody had moved, so they stay where they are. */
export function dropCrossings(world: string): void {
  for (const waiting of [...held.values()]) if (waiting.passing.world === world) drop(waiting, 'Play was closed.')
}

function finish(passing: Passing): Crossed {
  const { world, payload, crossing, options } = passing
  const who = passing.who.filter((id) => payload.who.includes(id))
  if (!who.length) throw new CrossingError('Nobody goes on.')
  // Someone joining the game by going somewhere brings their sheet into it.
  for (const id of who) if (!splitNpcRef(id) && !beingOf(saves.get(passing.save), id) && !saves.get(passing.save).characters[id] && findSheet(id, world)) bring(passing.save, id)
  const plan = planNow(passing, saves.get(passing.save), who)
  const party = partyMembers(saves.get(passing.save))
  if (plan.seconds > 0) advanceWorldTime(passing.save, plan.seconds, 'travel:' + plan.words, who.filter((id) => party.includes(id)))

  const before = saves.get(passing.save)
  const there = moved(before, who, plan.landings, world)
  const maps = [...new Set(plan.landings.flatMap((l) => (l.at ? [l.at.map] : [])))]
  const woken = maps.reduce((save, map) => {
    const use = worlds.outlineUse(world, map)
    return use ? wakeSpawners(save, use.instance, true, use) : save
  }, there)
  const after = saves.write(options.also ? options.also(woken) : woken)
  remember(passing.id, before, after, who)
  npcs.emit('changed', world)

  const told = CrossingPayload.of({ who, from: payload.from, to: payload.to, by: crossing.by, seconds: plan.seconds })
  const thing = plan.thing ?? crossing.thing ?? null
  for (const signal of [OnCross, OnArrive]) for (const listener of crossingListeners()) tell(passing, signal as SignalDef<never>, told, listener, thing)

  const lead = Math.max(0, who.indexOf(worlds.meta(world).player ?? ''))
  const land = plan.landings[lead]
  const crossed: Crossed = {
    state: 'crossed',
    id: passing.id,
    people: who.map((id, i) => ({ who: id, map: plan.landings[i].at?.map ?? null })),
    map: land.at?.map ?? null,
    place: land.where ?? land.inside,
    seconds: plan.seconds,
    to: plan.words,
    outcome: passing.outcome
  }
  if (who.some((id) => party.includes(id))) recordTravel(passing.save, crossed)
  return crossed
}

function recordTravel(save: string, crossed: Crossed): void {
  const [{ who }] = crossed.people
  const minutes = Math.round(crossed.seconds / 60)
  recordWorldBeat(save, {
    ...(crossed.place ? { placeKey: crossed.place } : {}),
    ...(crossed.map ? { mapId: crossed.map } : {}),
    category: 'travel',
    actor: { kind: 'sheet', id: who, name: who },
    origin: { kind: 'user', asSheet: who },
    summary: `Went to ${crossed.to}${minutes > 0 ? ` (${minutes} min)` : ''}.`,
    details: { mode: crossed.map ? 'map' : 'scene', placeKey: crossed.place, mapId: crossed.map, travelMinutes: minutes, party: crossed.people.map((p) => p.who) }
  })
}
