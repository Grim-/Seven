import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { GameDef } from '../src/shared/game/defs'
import type { PlaceDoor } from '../src/shared/game/geography'
import type { MapData, MapLayerData, TileLayerData, Tileset } from '../src/shared/maps'
import { chunkedTiles } from '../src/shared/mapLayers/tileGrid'
import { PALETTE, TERRAIN as terrain } from './support/bakedMap'
import { stored } from './support/heldMapFixture'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-map-spaces-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

await import('../src/shared/mapGen')
const { catalogData, catalogFrom, defTypes, starterDefs } = await import('../src/shared/game/defs')
const { findPath, walkingNav } = await import('../src/shared/game/nav')
const { ANY_ZOOM, newObject, withChildren } = await import('../src/shared/maps')
const { completeMapLayer, mapMiddle, mapSpace, mapSpaces, withMapSpace } = await import('../src/shared/mapLayers/completeMap')
const { bakeMap } = await import('../src/shared/mapBake')
const { resultSource } = await import('../src/shared/mapGen/generatedSource')
const { blankMap } = await import('../src/shared/graphTypes')
const { mapGenMaterialRegistry } = await import('../src/shared/extensions/mapGen/materials')
const { InteractionPoint, interactionPoint } = await import('../src/shared/game/components/InteractionPoint')
const { addMap } = await import('./support/addMap')
const { PLACE_TYPE_KEY } = await import('../src/shared/world')

const defs: Record<string, GameDef[]> = Object.fromEntries(defTypes().map((t) => [t.type, starterDefs(t)]))
const cat = catalogFrom(catalogData(defs))

const TILE = 16
const OPEN = 1
const WALL = 2
const tileset: Tileset = { id: 'ts', name: 'Ground', image: 'g.png', first: 1, tile: { w: TILE, h: TILE }, columns: 2, count: 2, margin: 0, spacing: 0, collision: { 1: 'never' } }
const base = { visible: true, opacity: 1, offset: { x: 0, y: 0 }, zoom: ANY_ZOOM }

/** A map layer `id`, 64 by 64 tiles, each tile from `paint`. */
function space(id: string, paint: (column: number, row: number) => number): MapLayerData {
  const tiles = Array.from({ length: 64 * 64 }, (_, i) => paint(i % 64, Math.floor(i / 64)))
  const ground: TileLayerData = { ...base, id: id + '-ground', name: 'Ground', kind: 'tiles', chunks: chunkedTiles(64, 64, tiles) }
  return { ...base, id, name: id, kind: 'map', area: { column: 0, row: 0, columns: 64, rows: 64 }, layers: [ground], collision: { types: [], chunks: {} } }
}

/** A keep with a walled yard (a wall down column 40) and an open cellar the same size, both at the same points. */
const keep: MapData = { id: 'keep', name: 'Keep', tile: { w: TILE, h: TILE }, tilesets: [tileset], layers: [space('yard', (c) => (c === 40 ? WALL : OPEN)), space('cellar', () => OPEN)], updatedAt: 0 }
const from = { x: 8, y: 8 }
const to = { x: 50 * TILE + 8, y: 8 }

test('a map layer is held alone: loading an area of one reads none of the other', async () => {
  const { held, asked } = stored(keep)
  await held.need([{ space: 'cellar', column: 0, row: 0, columns: 64, rows: 64 }])
  assert.ok(asked.length > 0)
  assert.ok(asked.every((key) => key.startsWith('cellar')), 'only the cellar is read')
  assert.equal(held.holds('yard-ground', '0,0'), false)
  assert.equal(held.holds('cellar-ground', '0,0'), true)
})

test('a map layer is walked alone: the wall of one does not block the other at the same points', () => {
  assert.equal(findPath(walkingNav(mapSpace(keep, 'yard'), cat).grid, from, to), null, 'the yard wall has no gap')
  assert.ok(findPath(walkingNav(mapSpace(keep, 'cellar'), cat).grid, from, to), 'the cellar under it is open')
})

test('a map layer is generated alone: baking one leaves the other as it was', async () => {
  const grass = mapGenMaterialRegistry.get('grass')!
  const land = blankMap(8, 8, 1)
  land.tiles.fill(grass.code)
  const yard = completeMapLayer('Yard', 8, 8)
  const cellar = completeMapLayer('Cellar', 8, 8)
  const draft: MapData = { id: 'm', name: 'M', tile: { w: 32, h: 32 }, tilesets: [PALETTE], layers: [yard, cellar], updatedAt: 0 }
  const baked = (await bakeMap({ map: draft, generated: resultSource({ map: land, anchors: null, terrains: {}, goBetween: true, name: 'Cellar' }), into: cellar.id, label: 'Cellar', terrain, tileset: PALETTE })).map
  const [bakedYard, bakedCellar] = mapSpaces(baked)
  assert.deepEqual(bakedYard, yard, 'the yard is untouched')
  assert.ok(bakedCellar.cells, 'the cellar gets its cells')
  assert.notDeepEqual(bakedCellar.layers, cellar.layers, 'and its tiles')
})

test('a map with one map layer reads as it always did: the layer is filled in and nothing changes', async () => {
  const { maps } = await import('../src/engine/maps/store')
  const { readMapArea, MapAreaError } = await import('../src/engine/maps/areaRead')
  const field = completeMapLayer('Field', 8, 8)
  const one = maps.create('Field', { tile: { w: 32, h: 32 }, layers: [field] })
  const read = maps.outline(one.id)!.map
  assert.equal(mapMiddle(read).layer, field.id)
  assert.deepEqual(withMapSpace(read, mapSpace(read, field.id)), read, 'its space put back is the map as it was')
  assert.match(readMapArea(one.id, null, null, { column: 0, row: 0, columns: 4, rows: 4 }), new RegExp(`map layer ${field.id}`), 'no map layer need be named')
  const two = maps.create('Two', { tile: { w: 32, h: 32 }, layers: [completeMapLayer('Up', 8, 8), completeMapLayer('Down', 8, 8)] })
  assert.throws(() => readMapArea(two.id, null, null, { column: 0, row: 0, columns: 4, rows: 4 }), (err: unknown) => err instanceof MapAreaError && /more than one map layer/.test(err.message))
  maps.remove(one.id)
  maps.remove(two.id)
})

test('a door between two map layers of one map goes down and comes back up', async () => {
  const { maps } = await import('../src/engine/maps/store')
  const { worlds } = await import('../src/engine/worlds/store')
  const { saves } = await import('../src/engine/worlds/saves')
  const { crossTo } = await import('../src/engine/worlds/crossing')
  const { visitOf, wayBack } = await import('../src/shared/game/crossing')
  const yard = completeMapLayer('Yard', 16, 16)
  const cellar = completeMapLayer('Cellar', 8, 8)
  const hatch = newObject('Hatch', 'hatch.png', { w: 32, h: 32 }, { x: 4 * 32, y: 4 * 32 })
  const map = maps.create('Keep', { tile: { w: 32, h: 32 }, layers: [withChildren(yard, [...yard.layers, hatch]) as MapLayerData, cellar] })
  const world = worlds.create('Keep').id
  worlds.put(world, PLACE_TYPE_KEY, 'cellar', { Name: 'Cellar' }, 'template')
  await addMap(world, map.id)
  const door: PlaceDoor = { id: 'down', label: 'Hatch', approach: { x: 0, y: 24, type: InteractionPoint.type, action: 'down' }, destination: map.id, destinationLayer: cellar.id, arrival: { x: 48, y: 48 }, returnOffset: { x: 0, y: 40 } }
  worlds.saveUseOnly(world, { ...worlds.outlineUse(world, map.id)!, entrances: { cellar: { object: hatch.id, collision: '', doors: [door] } } })
  const center = { x: 4 * 32 + 16, y: 4 * 32 + 16 }
  const approach = interactionPoint(center, [door.approach], door.id)
  saves.create(world, 'Run', false)
  const run = saves.currentOrNull(world)!
  saves.write({ ...run, stand: { [map.id]: { hero: { layer: yard.id, at: approach } } } })

  const down = crossTo(world, { who: ['hero'], to: { type: 'door', place: 'cellar', door: door.id }, by: 'Hatch' })
  assert.equal(down.state === 'crossed' && down.map, map.id, 'on the same map')
  const below = saves.currentOrNull(world)!
  assert.deepEqual(below.stand[map.id].hero, { layer: cellar.id, at: door.arrival }, 'the door leads into the cellar')
  assert.equal(wayBack(below, 'hero').at(-1)?.layer, yard.id, 'and remembers the yard to come back to')
  assert.equal(visitOf(below, 'hero')?.place, 'cellar')

  crossTo(world, { who: ['hero'], to: { type: 'back' }, by: 'Hatch' })
  const above = saves.currentOrNull(world)!
  const back = { layer: yard.id, at: { x: center.x + door.returnOffset.x, y: center.y + door.returnOffset.y } }
  assert.deepEqual(above.stand[map.id].hero, back, 'leaving comes back up into the yard by the hatch')
  assert.equal(visitOf(above, 'hero'), null)
  assert.equal(above.cameFrom, undefined)
  worlds.saveUseOnly(world, { ...worlds.outlineUse(world, map.id)!, entrances: {} })
  worlds.dropMap(world, map.id)
  maps.remove(map.id)
})

process.on('exit', () => fs.rmSync(home, { recursive: true, force: true }))
