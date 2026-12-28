import { layerOn, mapThingKey, mapThingOf, PROP_THING, TRIGGER_THING, type WorldMapUse } from '@shared/maps'
import { thingsInSpaces } from '@shared/mapLayers/completeMap'
import { type EffectOutcome, placedKey, type PlacedRef } from '@shared/effects'
import { saveInPlay } from '../../worlds/playLayer'
import { worlds } from '../../worlds/store'
import { makeConditionContext } from '@shared/game/rules/conditions'
import { test } from '@shared/game/core'
import { ALL_SIGNALS, wireActKind } from '@shared/game/wireActs'
import { registerWorldAct } from '../acts'
import { placedThing } from '../placed'
import { placedEntity } from '../run'
import { wireRunner } from '../wires'

function placedOf(key: string): PlacedRef | null {
  const rest = key.startsWith('placed:') ? key.slice('placed:'.length) : ''
  const at = rest.indexOf(':')
  return at > 0 ? { map: rest.slice(0, at), id: rest.slice(at + 1) } : null
}

function thingOfPlaced(use: WorldMapUse, id: string): string {
  return mapThingKey(thingsInSpaces(use.instance, 'triggers').some((t) => t.id === id) ? TRIGGER_THING : PROP_THING, id)
}

function deliver(world: string, from: PlacedRef, event: string, path: string[], outcome: EffectOutcome, actorSheet?: string): string[] {
  const use = worlds.outlineUse(world, from.map)
  if (!use) return []
  const fromKey = thingOfPlaced(use, from.id)
  const source = placedThing(world, from.map, from.id)?.name ?? from.id
  const out: string[] = []
  for (const link of (use.links ?? []).filter((l) => l.from === fromKey && (l.signal === ALL_SIGNALS || l.signal === event))) {
    const at: PlacedRef = { map: from.map, id: mapThingOf(link.to).id }
    const target = placedThing(world, at.map, at.id)
    const flags = saveInPlay(world, true)?.flags ?? {}
    if (!target || !layerOn(use, fromKey, flags) || !layerOn(use, link.to, flags)) continue
    const key = placedKey(at)
    if (path.includes(key)) {
      out.push(`Stopped: loop at ${target.name}.`)
      continue
    }
    if (link.when?.length) {
      const self = placedEntity(world, at)
      if (!self) continue
      const ctx = makeConditionContext(self, { flags, seed: link.id + ':' + event, payload: { event } })
      if (!link.when.every(rule => test(rule, ctx))) continue
    }
    const act = link.act
    const run = wireRunner(act.type)
    if (!run) continue
    out.push(`${source} → ${target.name}: ${wireActKind(act.type)?.describe(act, event) ?? event}`)
    out.push(...run({ actorSheet, outcome, world, at, act, incoming: event, path: [...path, key] }))
  }
  return out
}

registerWorldAct('link_emit', (data, { world, targetKey, outcome }) => {
  const from = targetKey ? placedOf(targetKey) : null
  const event = String(data.event ?? '').trim()
  if (!world || !from || !event) return null
  const path = Array.isArray(data.path) ? data.path.map(String) : []
  const actor = typeof data.actorSheet === 'string' ? data.actorSheet : undefined
  const key = placedKey(from)
  const lines = deliver(world, from, event, path.includes(key) ? path : [...path, key], outcome, actor)
  return lines.length ? lines.join('\n') : null
})
