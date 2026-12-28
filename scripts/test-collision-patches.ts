import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { MapData, MapLayerData, TileLayerData, Tileset } from '../src/shared/maps'
import { chunkNumber, tileNumber } from '../src/shared/mapLayers/chunk'
import { chunkedTiles } from '../src/shared/mapLayers/tileGrid'

const { ANY_ZOOM, COLLISION_CHUNK, newObject } = await import('../src/shared/maps')
const { placedKey } = await import('../src/shared/effects')
const { chunkPatchAt, collisionPatches, patchType, repaintCollisionPatches, TileFlood } = await import('../src/shared/mapLayers')

type Patches = ReturnType<typeof collisionPatches>


/** The collision type of the patch a tile is in. */
const typeAt = (patches: Patches, column: number, row: number): string => patchType(patches, chunkPatchAt(patches, column, row) as number)

/** The tiles (`tileNumber`) of the patch a tile is in, flooded through every chunk. */
const patchOf = (patches: Patches, column: number, row: number): Set<number> => {
  const seed = typeAt(patches, column, row)
  return new Set(new TileFlood(patches.area, column, row, (c, r) => typeAt(patches, c, r) === seed, () => true).tiles)
}

/** Whether two tiles are in one patch. */
const joined = (patches: Patches, a: [number, number], b: [number, number]): boolean => patchOf(patches, ...a).has(tileNumber(...b))

const MUD = 1
const GRASS = 2
const WATER = 3

const tileset: Tileset = { id: 'ts', name: 'Ground', image: 'ground.png', first: 1, tile: { w: 16, h: 16 }, columns: 4, count: 4, margin: 0, spacing: 0, collision: { 0: 'mud', 2: 'water' } }
const base = { visible: true, opacity: 1, offset: { x: 0, y: 0 }, zoom: ANY_ZOOM }

function world(columns: number, rows: number, paint: (column: number, row: number) => number): { map: MapData; layer: MapLayerData } {
  const tiles: TileLayerData = { ...base, id: 'ground', name: 'Ground', kind: 'tiles', chunks: chunkedTiles(columns, rows, Array.from({ length: columns * rows }, (_, i) => paint(i % columns, Math.floor(i / columns)))) }
  const layer: MapLayerData = { ...base, id: 'map', name: 'Map', kind: 'map', area: { column: 0, row: 0, columns, rows }, layers: [tiles], collision: { types: [], chunks: {} } }
  const map: MapData = { id: 'm', name: 'M', tile: { w: 16, h: 16 }, tilesets: [tileset], layers: [layer], updatedAt: 0 }
  return { map, layer }
}

test('one grass tile in a field of mud is its own patch, and the mud around it stays one patch', () => {
  const { map, layer } = world(9, 9, (c, r) => (c === 4 && r === 4 ? GRASS : MUD))
  const patches = collisionPatches(map, layer, {})
  assert.deepEqual([...patchOf(patches, 4, 4)], [tileNumber(4, 4)])
  assert.equal(typeAt(patches, 4, 4), '')
  assert.equal(typeAt(patches, 0, 0), 'mud')
  assert.equal(patchOf(patches, 0, 0).size, 80)
  for (const at of [[3, 4], [5, 4], [4, 3], [4, 5], [8, 8]] as [number, number][]) assert.ok(joined(patches, [0, 0], at))
})

test('a sea crossing many chunks is one patch', () => {
  const size = COLLISION_CHUNK * 3
  const { map, layer } = world(size, size, (c) => (c < size / 2 ? WATER : MUD))
  const patches = collisionPatches(map, layer, {})
  assert.equal(typeAt(patches, 0, 0), 'water')
  assert.ok(joined(patches, [0, 0], [size / 2 - 1, size - 1]))
  assert.ok(!joined(patches, [0, 0], [size / 2, 0]))
})

test('painting collision splits a patch, and clearing it joins them again', () => {
  const size = COLLISION_CHUNK * 2
  const { map, layer } = world(size, size, () => MUD)
  const patches = collisionPatches(map, layer, {})
  assert.ok(joined(patches, [0, 0], [size - 1, 0]))

  const wall = Array.from({ length: COLLISION_CHUNK * COLLISION_CHUNK }, (_, i) => (i % COLLISION_CHUNK === COLLISION_CHUNK - 1 ? 1 : 0))
  const walled: MapLayerData = { ...layer, collision: { types: ['wall'], chunks: { '0,0': wall, '0,1': wall } } }
  repaintCollisionPatches(patches, map, walled, {}, ['0,0', '0,1'])
  assert.ok(!joined(patches, [0, 0], [size - 1, 0]))
  assert.equal(typeAt(patches, COLLISION_CHUNK - 1, 5), 'wall')

  repaintCollisionPatches(patches, map, layer, {}, ['0,0', '0,1'])
  assert.ok(joined(patches, [0, 0], [size - 1, 0]))
})

test('an object on passable ground blocks it, and its open state clears it again', () => {
  const { map, layer } = world(6, 6, () => GRASS)
  const door = { ...newObject('Door', '', { w: 16, h: 16 }, { x: 32, y: 32 }), id: 'door', collision: 'wall', states: [{ id: 'open', flag: 'open', collision: '' }] }
  const placed: MapLayerData = { ...layer, layers: [...layer.layers, door] }
  const withDoor: MapData = { ...map, layers: [placed] }
  const shut = collisionPatches(withDoor, placed, {})
  assert.equal(typeAt(shut, 2, 2), 'wall')
  assert.equal(typeAt(shut, 3, 3), '')
  const open = collisionPatches(withDoor, placed, { [placedKey({ map: 'm', id: 'door' })]: { open: true } })
  assert.equal(typeAt(open, 2, 2), '')
  assert.ok(joined(open, [2, 2], [0, 0]))
})

test('painting clear over a tile removes its collision', () => {
  const { map, layer } = world(4, 4, () => WATER)
  const clear = Array.from({ length: COLLISION_CHUNK * COLLISION_CHUNK }, (_, i) => (i === 0 ? 1 : 0))
  const patches = collisionPatches(map, { ...layer, collision: { types: [''], chunks: { '0,0': clear } } }, {})
  assert.equal(typeAt(patches, 0, 0), '')
  assert.equal(typeAt(patches, 1, 0), 'water')
})

test('only the chunks read are labelled, and a flood waits at chunks it can’t read until let in', () => {
  const size = COLLISION_CHUNK * 4
  const { map, layer } = world(size, size, () => MUD)
  const patches = collisionPatches(map, layer, {})
  assert.equal(patches.labels.size, 0)
  assert.equal(typeAt(patches, size - 1, size - 1), 'mud')
  assert.deepEqual([...patches.labels.keys()], [chunkNumber(3, 3)])
  const open = new Set(['0,0', '1,0'])
  const loaded = (c: number, r: number) => open.has(`${Math.floor(c / COLLISION_CHUNK)},${Math.floor(r / COLLISION_CHUNK)}`)
  const flood = new TileFlood(layer.area, 0, 0, (c, r) => typeAt(patches, c, r) === 'mud', loaded)
  assert.equal(flood.tiles.length, COLLISION_CHUNK * COLLISION_CHUNK * 2)
  assert.deepEqual([...patches.labels.keys()].sort((a, b) => a - b), [chunkNumber(0, 0), chunkNumber(1, 0), chunkNumber(3, 3)])
  assert.deepEqual(flood.waiting.sort(), ['0,1', '1,1', '2,0'])
  open.add('2,0')
  flood.resume(['2,0'])
  assert.equal(flood.tiles.length, COLLISION_CHUNK * COLLISION_CHUNK * 3)
  assert.deepEqual(flood.waiting.sort(), ['0,1', '1,1', '2,1', '3,0'])
})

test('a growing flood loads chunks up to its most, then stops and says where', async () => {
  const size = COLLISION_CHUNK * 8
  const open = new Set(['0,0'])
  const loaded = (c: number, r: number) => open.has(`${Math.floor(c / COLLISION_CHUNK)},${Math.floor(r / COLLISION_CHUNK)}`)
  const flood = new TileFlood({ column: 0, row: 0, columns: size, rows: size }, 0, 0, () => true, loaded)
  const stop = await flood.grow(async (keys) => keys.forEach((k) => open.add(k)), 5)
  assert.equal(stop.stopped, true)
  assert.equal(open.size, 6)
  assert.equal(flood.tiles.length, COLLISION_CHUNK * COLLISION_CHUNK * 6)
  assert.ok(stop.waiting.length > 0)
  const rest = await flood.grow(async (keys) => keys.forEach((k) => open.add(k)), 64)
  assert.equal(rest.stopped, false)
  assert.equal(flood.tiles.length, size * size)
})
