import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { MapData, MapLayerData } from '../src/shared/maps'
import './support/viteGlob'

const { readMapRef, storedRef, writeMapRef } = await import('../src/shared/mapGen/mapRef')
const { madeLayerOf } = await import('../src/shared/mapGen/storedMap')
const { ANY_ZOOM } = await import('../src/shared/maps')

const base = { visible: true, opacity: 1, offset: { x: 0, y: 0 }, zoom: ANY_ZOOM }
const complete = (id: string, name: string, made: boolean, layers: MapLayerData[] = []): MapLayerData =>
  ({ ...base, id, name, kind: 'map', area: { column: 0, row: 0, columns: 8, rows: 8 }, layers, collision: { types: [], chunks: {} }, ...(made ? { made: { made: {} } } : {}) }) as MapLayerData
/** A town with a made map, holding a made cellar inside it, beside an unmade field. */
const map: MapData = {
  id: 'm',
  name: 'Town',
  tile: { w: 16, h: 16 },
  tilesets: [],
  layers: [complete('town', 'Streets', true, [complete('cellar', 'Cellar', true)]), complete('field', 'Field', false)],
  updatedAt: 0
}

test('a reference can name a map inside a stored map, and old references read as before', () => {
  for (const ref of [
    { kind: 'blueprint', map: 'm' },
    { kind: 'blueprint', map: 'm', inside: 'cellar' },
    { kind: 'world', world: 'w', map: 'm', inside: 'cellar' },
    { kind: 'active', world: 'w', inside: 'cellar' }
  ] as const) assert.deepEqual(readMapRef(writeMapRef(ref)), ref)
  assert.deepEqual(readMapRef('world|w|m'), { kind: 'world', world: 'w', map: 'm' })
  assert.deepEqual(readMapRef('world|w|m#'), { kind: 'world', world: 'w', map: 'm' })
  assert.deepEqual(storedRef({ kind: 'world', world: 'w', map: 'm', inside: 'cellar' }), { kind: 'world', world: 'w', map: 'm' })
})

test('reading a map inside another takes that one, at any depth; a map holding several asks which', () => {
  assert.equal(madeLayerOf(map, 'cellar').layer?.id, 'cellar')
  assert.equal(madeLayerOf(map, 'town').layer?.id, 'town')
  assert.match(madeLayerOf(map, 'field').issue ?? '', /never generated/)
  assert.match(madeLayerOf(map, 'gone').issue ?? '', /no such map/)
  const whole = madeLayerOf(map)
  assert.equal(whole.layer, null)
  assert.match(whole.issue ?? '', /holds 2 made maps.*pick/)
})
