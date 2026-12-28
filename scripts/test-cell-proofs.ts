import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { MapData, TileLayerData, WorldMapUse } from '../src/shared/maps'
import { bakedMap, PALETTE, TERRAIN as terrain } from './support/bakedMap'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-cell-proofs-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

// Loaded only once SEVEN_HOME points at the temp folder: it reaches the engine, which picks its data folder when loaded.
const { wholeEdit, wholeOf } = await import('./support/storedMaps')

await import('../src/shared/mapGen')
const { bakeMap } = await import('../src/shared/mapBake')
const { resultSource } = await import('../src/shared/mapGen/generatedSource')
const { blankMap } = await import('../src/shared/graphTypes')
const { mapGenMaterialRegistry } = await import('../src/shared/extensions/mapGen/materials')
const { tileLayersIn } = await import('../src/shared/mapLayers/tileLayers')
const { collisionLayersIn, collisionTypeReader } = await import('../src/shared/mapLayers')
const { completeMapLayer, mapSpace, mapSpaces } = await import('../src/shared/mapLayers/completeMap')
const { changeLayer, wholeMap } = await import('../src/shared/maps')
const { MapCells } = await import('../src/shared/game/cells/MapCells')
const { mergeMapCells } = await import('../src/shared/game/cells/mapCellEdits')
const { cellEditStep } = await import('../src/shared/game/cells/useCellSteps')
const { addMap } = await import('./support/addMap')
const { resolveRegionAt } = await import('../src/shared/game/zones')

const grass = mapGenMaterialRegistry.get('grass')!
const sea = mapGenMaterialRegistry.get('sea_water')!

/** A 32×32-tile map, sea on the left half and grass on the right. */
const coast = () => bakedMap(32, 32, (column) => (column < 16 ? 'sea_water' : 'grass'))

/** The map with every tile of its ground painted with `gid`. */
function repainted(map: MapData, gid: number): MapData {
  const [layer] = collisionLayersIn(map.layers)
  const ground = tileLayersIn(layer.layers)[0]
  return { ...map, layers: changeLayer(map.layers, ground.id, (l) => ({ ...(l as TileLayerData), chunks: Object.fromEntries(Object.entries((l as TileLayerData).chunks).map(([key, part]) => [key, part.map((t) => (t ? gid : t))])) })) }
}

const use = (map: MapData, cellRegions: Record<string, string>): WorldMapUse => ({ instance: map, map: map.id, template: map.id, stand: {}, cellRegions })
/** A map's first map layer, as its own space. */
const firstSpace = (map: MapData) => mapSpace(map, mapSpaces(map)[0].id)
const ids = (map: MapData) => [...MapCells.of(firstSpace(map)).ids()].sort()

test('painting terrain leaves cells and regions untouched, on a map and on a world copy', async () => {
  const { maps } = await import('../src/engine/maps/store')
  const { worlds } = await import('../src/engine/worlds/store')
  const baked = await coast()
  const map = maps.create('Coast', { tile: baked.tile, tilesets: baked.tilesets, layers: baked.layers })
  const before = ids(wholeOf(maps.read(map.id)!))
  assert.ok(before.length > 0)
  const read = maps.read(map.id)!
  maps.saveParts(wholeEdit(read, repainted(wholeOf(read), grass.code)))
  assert.deepEqual(ids(wholeOf(maps.read(map.id)!)), before, 'saving painted tiles keeps every cell')

  const world = worlds.create('Painted')
  worlds.put(world.id, 'region', 'north', { Name: 'The North' }, 'template')
  worlds.put(world.id, 'region', 'south', { Name: 'The South' }, 'template')
  await addMap(world.id, map.id)
  const placed = worlds.outlineUse(world.id, map.id)!
  const regions = { [before[0]]: 'north', [before[1]]: 'south' }
  worlds.saveUseOnly(world.id, { ...placed, cellRegions: regions })
  const copy = worlds.mapRead(world.id, map.id)!
  const edit = wholeEdit(copy, repainted(wholeOf(copy), sea.code))
  worlds.saveMapParts(world.id, { ...worlds.outlineUse(world.id, map.id)!, instance: edit.map }, edit)
  assert.deepEqual(ids(wholeOf(worlds.mapRead(world.id, map.id)!)), before, "the world copy's cells are kept")
  assert.deepEqual(worlds.outlineUse(world.id, map.id)!.cellRegions, regions, 'and so are its regions')
  worlds.dropMap(world.id, map.id)
  maps.remove(map.id)
})

test('a cell edit on a world copy carries its regions, and undoing it gives back the cells and regions as they were', async () => {
  const map = await coast()
  const cells = MapCells.of(firstSpace(map))
  const [a, b] = cells.all().flatMap((c) => cells.neighbours(c.id).filter((d) => d.domain === c.domain).map((d) => [c, d])).find(Boolean)!
  const start = use(map, { [a.id]: 'north', [b.id]: 'south' })
  const edit = mergeMapCells(firstSpace(map), [a.id, b.id])
  const step = cellEditStep(start, edit)
  const done = step.done(start)
  const [merged] = edit.made
  assert.equal(done.cellRegions?.[merged], 'north', 'the merged cell takes the first cell’s region')
  assert.equal(done.cellRegions?.[a.id], undefined)
  assert.ok(!MapCells.of(firstSpace(done.instance)).find(b.id), 'the merged cells are gone')
  const undone = step.undone(done)
  assert.deepEqual(ids(undone.instance), ids(map), 'undo gives back every cell')
  assert.deepEqual(undone.cellRegions, start.cellRegions, 'and every region on them')
})

test('a sea region resolves at a point the same way a land region does', async () => {
  const map = await coast()
  const space = firstSpace(map)
  const cells = MapCells.of(space)
  const water = { x: 4 * 32, y: 16 * 32 }
  const land = { x: 28 * 32, y: 16 * 32 }
  const seaCell = cells.at(water)!
  const landCell = cells.at(land)!
  assert.equal(seaCell.domain, 'water')
  assert.equal(landCell.domain, 'land')
  const regions = { deep: { Name: 'The Deep' }, shore: { Name: 'The Shore' } }
  const painted = use(map, { [seaCell.id]: 'deep', [landCell.id]: 'shore' })
  assert.equal(resolveRegionAt({ layer: space.space, at: water }, painted, regions, undefined, null, wholeMap(map)), 'deep')
  assert.equal(resolveRegionAt({ layer: space.space, at: land }, painted, regions, undefined, null, wholeMap(map)), 'shore')
})

test('two map layers of one map each keep their own collision and cells', async () => {
  const field = blankMap(16, 16, 1)
  field.tiles.fill(grass.code)
  const lake = blankMap(8, 8, 1)
  lake.tiles.fill(sea.code)
  const outer = completeMapLayer('World', 16, 16)
  const inner = completeMapLayer('Lake', 8, 8)
  const draft: MapData = { id: 'm', name: 'M', tile: { w: 32, h: 32 }, tilesets: [PALETTE], layers: [outer, inner], updatedAt: 0 }
  const once = (await bakeMap({ map: draft, generated: resultSource({ map: field, anchors: null, terrains: {}, goBetween: true, name: 'Field' }), into: outer.id, label: 'World', terrain, tileset: PALETTE })).map
  const both = (await bakeMap({ map: once, generated: resultSource({ map: lake, anchors: null, terrains: {}, goBetween: true, name: 'Lake' }), into: inner.id, label: 'Lake', terrain, tileset: PALETTE })).map
  const [world, placed] = collisionLayersIn(both.layers)
  assert.deepEqual(world.collision, collisionLayersIn(once.layers)[0].collision, 'baking the lake leaves the outer collision alone')
  assert.deepEqual(placed.collision.types, [sea.collision], 'the lake holds its own collision')
  const worldType = collisionTypeReader(both, world, {})
  const lakeType = collisionTypeReader(both, placed, {})
  assert.equal(worldType(2, 2), '', 'the world is still open field where the lake has water')
  assert.equal(lakeType(2, 2), sea.collision, 'the lake reads its own ground, in its own tiles')
  assert.ok(placed.cells && MapCells.of(mapSpace(both, placed.id)).layerAt({ x: 2 * 32, y: 2 * 32 }) === placed.id, 'and it brings its own cells')
  assert.equal(MapCells.of(mapSpace(both, world.id)).layerAt({ x: 2 * 32, y: 2 * 32 }), world.id, 'while the world reads only its own')
})

process.on('exit', () => fs.rmSync(home, { recursive: true, force: true }))
