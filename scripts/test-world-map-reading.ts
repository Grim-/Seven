import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { EntityRecord } from '../src/shared/game/core'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-world-map-reading-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

// Loaded only once SEVEN_HOME points at the temp folder: they reach the engine, which picks its data folder when loaded.
await import('../src/shared/game/components')
await import('../src/modules/game/characters')
const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
const { maps } = await import('../src/engine/maps/store')
const { worlds } = await import('../src/engine/worlds/store')
const { saves } = await import('../src/engine/worlds/saves')
const { worldEvents } = await import('../src/engine/worlds/events')
const { knowledge } = await import('../src/engine/worlds/knowledge')
const { saveSheet } = await import('../src/engine/library/sheets')
const { WorldMapReading } = await import('../src/engine/worldMap/WorldMapReading')
const { isNotFound } = await import('../src/shared/errors')

/** A character's game record with these pieces of its own. */
function body(uid: string, comps: EntityRecord['comps']): EntityRecord {
  return { uid, template: { kind: 'character_template', id: '' }, name: uid, comps }
}

const { bakedMap } = await import('./support/bakedMap')
const { wholeOf } = await import('./support/storedMaps')
const { MapCells } = await import('../src/shared/game/cells/MapCells')
const { mapSpace, mapSpaces } = await import('../src/shared/mapLayers/completeMap')
const { addMap } = await import('./support/addMap')
const { REGION_TYPE_KEY } = await import('../src/shared/world')

const road = maps.create('Road', { tile: { w: 32, h: 32 }, layers: [completeMapLayer('Ground', 8, 8)] })
const land = await bakedMap(16, 16, () => 'grass')
const fens = maps.create('Fens', { tile: land.tile, tilesets: land.tilesets, layers: land.layers })
const hills = maps.create('Hills', { tile: land.tile, tilesets: land.tilesets, layers: land.layers })
const world = worlds.create('Reading').id
for (const map of [road, fens, hills]) await addMap(world, map.id)
/** Gives every cell of a map's one map layer to a region. */
function paint(map: string, region: string): void {
  worlds.put(world, REGION_TYPE_KEY, region, { Name: region }, 'template')
  const whole = wholeOf(worlds.mapRead(world, map)!)
  const cells = Object.fromEntries([...MapCells.of(mapSpace(whole, mapSpaces(whole)[0].id)).ids()].map((id) => [id, region]))
  worlds.saveUseOnly(world, { ...worlds.outlineUse(world, map)!, cellRegions: cells })
}
paint(fens.id, 'marsh')
paint(hills.id, 'heath')

const friend = saveSheet({ id: null, title: 'Friend', fields: [], values: {} }).id
const stranger = saveSheet({ id: null, title: 'Stranger', fields: [], values: {} }).id
const hero = saveSheet({
  id: null,
  title: 'Hero',
  fields: [],
  values: {},
  relationships: [
    { id: 'r1', target: 'Friend', ref: `sheet/${friend}`, category: 'person', role: '', stance: 'friendly', notes: '', updatedAt: 0 },
    { id: 'r2', target: 'Nobody', category: 'person', role: '', stance: 'neutral', notes: '', updatedAt: 0 }
  ]
}).id
const pathfinder = saveSheet({ id: null, title: 'Pathfinder', fields: [], values: {} }).id
const layer = (map: string) => worlds.outlineUse(world, map)!.instance.layers[0].id

saves.create(world, 'Run', false)
const run = saves.currentOrNull(world)!
saves.write({
  ...run,
  party: [hero],
  characters: {
    [hero]: { game: body(hero, []), where: '', found: ['marsh'] },
    [friend]: { game: body(friend, []), where: '' },
    [pathfinder]: { game: body(pathfinder, [{ uid: 'chart', type: 'world_map', params: { revealsAll: true }, state: {}, comps: [] }]), where: '' }
  },
  stand: { [road.id]: { [hero]: { layer: layer(road.id), at: { x: 40, y: 40 } }, [friend]: { layer: layer(road.id), at: { x: 80, y: 40 } } } }
})

test('the party is known live where it stands, and so is the map it stands on', () => {
  const read = new WorldMapReading(world).read(hero)
  const me = read.people.find((p) => p.who === hero)
  assert.equal(me?.state, 'live')
  assert.equal(me?.map, road.id)
  assert.deepEqual(me?.spot, { layer: layer(road.id), at: { x: 40, y: 40 } })
  assert.ok(read.maps.some((m) => m.map === road.id && !m.revealed), 'the road is known, not revealed')
})

test('a region entered is known ground and all, and its map is known without being revealed', () => {
  const read = new WorldMapReading(world).read(hero)
  assert.deepEqual(read.regions.find((r) => r.key === 'marsh'), { key: 'marsh', ground: true })
  assert.ok(read.maps.some((m) => m.map === fens.id && !m.revealed))
  assert.ok(!read.maps.some((m) => m.map === hills.id), 'a map with nothing known on it stays unknown')
})

test('someone the reader has a relationship with is known, without knowing where they are', () => {
  const read = new WorldMapReading(world).read(hero)
  assert.deepEqual(read.people.find((p) => p.who === friend), { who: friend, map: null, spot: null, region: null, state: 'lastSeen', seenAt: null })
  assert.ok(!read.people.some((p) => p.who === stranger), 'someone with no relationship is not known')
  assert.equal(read.people.length, 2, 'a relationship with no link adds no one')
})

test('a chart that reveals every map reveals every map and every region on them', () => {
  const read = new WorldMapReading(world).read(pathfinder)
  assert.deepEqual(read.maps.map((m) => [m.map, m.revealed]).sort(), [road.id, fens.id, hills.id].map((m) => [m, true]).sort())
  assert.deepEqual(read.regions.map((r) => [r.key, r.ground]).sort(), [['heath', true], ['marsh', true]])
})

test('knowledge that links a region makes its borders known and its map known', () => {
  knowledge.save(world, { name: 'Heath lore', text: `The @world:${world}/region/heath lies past the hills.` })
  const read = new WorldMapReading(world).read(hero)
  assert.deepEqual(read.regions.find((r) => r.key === 'heath'), { key: 'heath', ground: false })
  assert.ok(read.maps.some((m) => m.map === hills.id && !m.revealed))
  knowledge.remove(world, 'heath_lore')
})

test('a rumour that reaches everywhere is heard; a dormant event is not', () => {
  const loud = worldEvents.save({ worldId: world, title: 'War', startsActive: true, rumours: [{ text: 'War in the east', reach: 'global' }] })
  const quiet = worldEvents.save({ worldId: world, title: 'Plot', rumours: [{ text: 'A plot', reach: 'global' }] })
  const read = new WorldMapReading(world).read(hero)
  assert.deepEqual(read.events, [{ id: loud.id }])
  worldEvents.remove(loud.id, world)
  worldEvents.remove(quiet.id, world)
})

test('reading for someone not in the game is a missing thing, not a failure', () => {
  assert.throws(() => new WorldMapReading(world).read('nobody'), (err: unknown) => isNotFound(err))
})

test('a reader outside the party still knows where they stand themself', () => {
  const read = new WorldMapReading(world).read(friend)
  const me = read.people.find((p) => p.who === friend)
  assert.equal(me?.state, 'live')
  assert.deepEqual(me?.spot, { layer: layer(road.id), at: { x: 80, y: 40 } })
  assert.ok(read.maps.some((m) => m.map === road.id))
})

test('a named game is read instead of the game in play', () => {
  const other = saves.write({ ...saves.create(world, 'Other', false), party: [hero], characters: { [hero]: { game: body(hero, []), where: '', found: ['heath'] } }, stand: {} })
  const read = new WorldMapReading(world).read(hero, other.id)
  assert.deepEqual(read.regions.map((r) => r.key), ['heath'])
  assert.deepEqual(new WorldMapReading(world).read(hero, run.id).regions.find((r) => r.key === 'marsh'), { key: 'marsh', ground: true })
})

test('a game of another world, or no game at all, is a missing thing', () => {
  const elsewhere = worlds.create('Elsewhere').id
  const theirs = saves.create(elsewhere, 'Theirs', false)
  assert.throws(() => new WorldMapReading(world).read(hero, theirs.id), (err: unknown) => isNotFound(err))
  assert.throws(() => new WorldMapReading(world).read(hero, 'no-such-game'), (err: unknown) => isNotFound(err))
})

process.on('exit', () => fs.rmSync(home, { recursive: true, force: true }))
