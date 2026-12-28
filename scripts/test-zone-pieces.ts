import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'

await import('../src/shared/game/components')
const { componentsFor, ENTITY_HOST } = await import('../src/shared/game/core')
const { Zone, ZonePiece } = await import('../src/shared/game/components')

const zoneTypes = ['zone.safety', 'zone.encounters', 'zone.terrain', 'zone.aura', 'zone.atmosphere', 'zone.puzzle']

test('a zone offers only zone pieces, all of them', () => {
  const offered = componentsFor(Zone.type)
  assert.ok(offered.every((C) => C.prototype instanceof ZonePiece))
  assert.deepEqual(offered.map((C) => C.type).sort(), [...zoneTypes].sort())
})

test('nothing else offers zone pieces', () => {
  for (const host of [ENTITY_HOST, 'item', 'ability', 'buff', 'trait', 'reaction']) {
    const offered = componentsFor(host).map((C) => C.type)
    assert.deepEqual(offered.filter((t) => zoneTypes.includes(t)), [], host)
  }
})

test('places keep their own pieces', () => {
  const offered = componentsFor(ENTITY_HOST).map((C) => C.type)
  assert.ok(offered.includes('place.scene') && offered.includes('place.map_portal'))
})
