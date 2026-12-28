import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { BakeStep } from '../src/shared/mapBake'
import type { MapData } from '../src/shared/maps'
import { COLLISION_CHUNK } from '../src/shared/mapLayers/chunk'
import { PALETTE, TERRAIN as terrain } from './support/bakedMap'

await import('../src/shared/mapGen')
const { bakeMap, bakeOrder } = await import('../src/shared/mapBake')
const { resultSource } = await import('../src/shared/mapGen/generatedSource')
const { blankMap } = await import('../src/shared/graphTypes')
const { mapGenMaterialRegistry } = await import('../src/shared/extensions/mapGen/materials')
const { tileLayersIn } = await import('../src/shared/mapLayers/tileLayers')
const { tileAt } = await import('../src/shared/mapLayers/tileGrid')
const { collisionLayersIn } = await import('../src/shared/mapLayers')
const { MapCells } = await import('../src/shared/game/cells/MapCells')
const { mapSpace, mapSpaces } = await import('../src/shared/mapLayers/completeMap')
/** The cells of a map's first map layer. */
const cellsOf = (map: MapData) => MapCells.of(mapSpace(map, mapSpaces(map)[0].id)).all()
const gridOf = (map: MapData) => collisionLayersIn(map.layers)[0].cells!
const gridCells = (grid: ReturnType<typeof gridOf>) => MapCells.from(grid).all()

const step = (id: string, reads: string[], makes: string[]): BakeStep => ({ id, label: id, reads, makes, outline: (s) => s })
const ids = (steps: BakeStep[]) => steps.map((s) => s.id)

test('a step runs after the steps that make what it reads, whatever order they were registered in', () => {
  assert.deepEqual(ids(bakeOrder([step('picture', ['cells'], []), step('cells', ['tiles'], ['cells']), step('tiles', [], ['tiles'])], [])), ['tiles', 'cells', 'picture'])
})

test('steps free to run in either order go by id, every time', () => {
  const steps = [step('tiles', [], ['tiles']), step('zeta', ['tiles'], ['z']), step('alpha', ['tiles'], ['a'])]
  assert.deepEqual(ids(bakeOrder(steps, [])), ['tiles', 'alpha', 'zeta'])
  assert.deepEqual(ids(bakeOrder([...steps].reverse(), [])), ['tiles', 'alpha', 'zeta'])
})

test('two steps making one part, a part no step makes, and steps waiting on each other are errors', () => {
  assert.throws(() => bakeOrder([step('a', [], ['tiles']), step('b', [], ['tiles'])], []), /both make tiles/)
  assert.throws(() => bakeOrder([step('a', ['nothing'], [])], []), /no step makes/)
  assert.throws(() => bakeOrder([step('a', ['y'], ['x']), step('b', ['x'], ['y'])], []), /wait on each other/)
})

test('baking gives one map layer with its ground tiles, collision from materials, and cells', async () => {
  const grass = mapGenMaterialRegistry.get('grass')!
  const sea = mapGenMaterialRegistry.get('sea_water')!
  const value = blankMap(8, 8, 1)
  for (let i = 0; i < 64; i++) value.tiles[i] = i % 8 < 4 ? sea.code : grass.code
  const draft: MapData = { id: 'm', name: 'M', tile: { w: 32, h: 32 }, tilesets: [PALETTE], layers: [], updatedAt: 0 }
  const { map, groundId } = await bakeMap({ map: draft, generated: resultSource({ map: value, anchors: null, terrains: {}, goBetween: true, name: 'Test' }), label: 'Graph', terrain, tileset: PALETTE })
  assert.equal(map.layers.length, 1)
  const [layer] = collisionLayersIn(map.layers)
  assert.ok(layer)
  assert.equal(tileLayersIn(layer.layers)[0].id, groundId)
  assert.deepEqual(layer.collision.types, [sea.collision])
  assert.equal(layer.collision.chunks['0,0'][0], 1)
  assert.equal(layer.collision.chunks['0,0'][4], 0)
  assert.ok(layer.cells && cellsOf(map).length > 0, 'its cells are on its complete map')
})

test('baked cells can be merged, split and have their border corners moved, keeping the area', async () => {
  const { mergeCells, moveBorderPoint, splitCell } = await import('../src/shared/game/cellEdits')
  const { area, vertex } = await import('../src/shared/game/cellRings')
  const grass = mapGenMaterialRegistry.get('grass')!
  const sea = mapGenMaterialRegistry.get('sea_water')!
  const value = blankMap(24, 24, 1)
  for (let i = 0; i < 576; i++) value.tiles[i] = (i % 24) + Math.floor(i / 24) < 20 ? sea.code : grass.code
  const draft: MapData = { id: 'm', name: 'M', tile: { w: 32, h: 32 }, tilesets: [PALETTE], layers: [], updatedAt: 0 }
  const grid = gridOf((await bakeMap({ map: draft, generated: resultSource({ map: value, anchors: null, terrains: {}, goBetween: true, name: 'Test' }), label: 'Graph', terrain, tileset: PALETTE })).map)
  const sizeOf = (g: typeof grid) => gridCells(g).reduce((s, c) => s + area(c.outline) + c.holes.reduce((t, h) => t + area(h), 0), 0)
  const whole = sizeOf(grid)
  const all = gridCells(grid)
  const corners = (c: (typeof all)[number]) => new Set(c.outline.map(vertex))
  const [a, b] = all.flatMap((c, i) => all.slice(i + 1)
    .filter(d => d.domain === c.domain && [...corners(c)].filter(k => corners(d).has(k)).length >= 2)
    .map(d => [c, d])).find(Boolean)!
  const merged = mergeCells(grid, [a.id, b.id])
  assert.equal(merged.made.length, 1)
  assert.ok(Math.abs(sizeOf(merged.subdivision) - whole) < 1e-3)
  const cell = MapCells.from(merged.subdivision).find(merged.made[0])!
  const split = splitCell(merged.subdivision, cell.id, { x: cell.site.x, y: 0 }, { x: cell.site.x, y: 768 })
  assert.ok(split.made.length >= 2)
  assert.ok(Math.abs(sizeOf(split.subdivision) - whole) < 1e-3)
  const inner = all.flatMap(c => c.outline).find(p => p.x > 0 && p.y > 0 && p.x < 768 && p.y < 768)!
  const moved = moveBorderPoint(grid, inner, { x: inner.x + 0.5, y: inner.y + 0.5 })
  assert.ok(moved.changed.length >= 2)
  assert.ok(Math.abs(sizeOf(moved.subdivision) - whole) < 1e-3)
})

test('cells cover water and land, and making them again gives new ids, never reused ones', async () => {
  const grass = mapGenMaterialRegistry.get('grass')!
  const sea = mapGenMaterialRegistry.get('sea_water')!
  const value = blankMap(16, 16, 1)
  for (let i = 0; i < 256; i++) value.tiles[i] = i % 16 < 8 ? sea.code : grass.code
  const draft: MapData = { id: 'm', name: 'M', tile: { w: 32, h: 32 }, tilesets: [PALETTE], layers: [], updatedAt: 0 }
  const generated = resultSource({ map: value, anchors: null, terrains: {}, goBetween: true, name: 'Test' })
  const first = (await bakeMap({ map: draft, generated, label: 'Graph', terrain, tileset: PALETTE })).map
  assert.deepEqual(new Set(cellsOf(first).map((c) => c.domain)), new Set(['land', 'water', '']), 'what a chunk has past the map is cells of its own')
  const again = (await bakeMap({ map: draft, generated, label: 'Graph', terrain, tileset: PALETTE })).map
  const ids = new Set(cellsOf(first).map((c) => c.id))
  assert.equal(ids.size, cellsOf(first).length)
  assert.ok(cellsOf(again).every((c) => !ids.has(c.id)))
})

test('generating into a blank map fills its own complete map, never a second one beside it', async () => {
  const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
  const value = blankMap(8, 8, 1)
  value.tiles.fill(mapGenMaterialRegistry.get('grass')!.code)
  const blank = completeMapLayer('Blank', 8, 8)
  const draft: MapData = { id: 'm', name: 'M', tile: { w: 32, h: 32 }, tilesets: [PALETTE], layers: [blank], updatedAt: 0 }
  const generated = resultSource({ map: value, anchors: null, terrains: {}, goBetween: true, name: 'Test' })
  const { map, groundId } = await bakeMap({ map: draft, generated, label: 'Graph', terrain, tileset: PALETTE })
  assert.equal(map.layers.length, 1)
  assert.equal(map.layers[0].id, blank.id)
  assert.equal(groundId, blank.layers[0].id)
  const two: MapData = { ...draft, layers: [blank, completeMapLayer('Other', 8, 8)] }
  await assert.rejects(bakeMap({ map: two, generated, label: 'Graph', terrain, tileset: PALETTE }), /select the one/)
  assert.equal((await bakeMap({ map: two, generated, into: blank.id, label: 'Graph', terrain, tileset: PALETTE })).map.layers.length, 2)
})

test('placing a generated island keeps the map around it, leaves Empty tiles alone, adds no landmarks, and keeps far cells', async () => {
  const { placeGenerated } = await import('../src/shared/mapBake')
  const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
  const sea = mapGenMaterialRegistry.get('sea_water')!
  const grass = mapGenMaterialRegistry.get('grass')!
  const side = 2 * COLLISION_CHUNK
  const ocean = blankMap(side, side, 1)
  ocean.tiles.fill(sea.code)
  const blank = completeMapLayer('World', side, side)
  const draft: MapData = { id: 'm', name: 'M', tile: { w: 32, h: 32 }, tilesets: [PALETTE], layers: [blank], updatedAt: 0 }
  const world = (await bakeMap({ map: draft, generated: resultSource({ map: ocean, anchors: null, terrains: {}, goBetween: true, name: 'Ocean' }), label: 'World', terrain, tileset: PALETTE })).map
  const island = blankMap(6, 6, 1)
  for (let y = 1; y < 5; y++) for (let x = 1; x < 5; x++) island.tiles[y * 6 + x] = grass.code
  const anchors = { width: 6, height: 6, values: new Float32Array(36) }
  anchors.values[2 * 6 + 2] = 1
  const placed = await placeGenerated({ map: world, generated: { map: island, anchors, terrains: {}, goBetween: true, name: 'Island' }, column: 10, row: 10, tileset: PALETTE, terrain })
  const before = tileLayersIn(collisionLayersIn(world.layers)[0].layers)[0]
  const after = tileLayersIn(collisionLayersIn(placed.layers)[0].layers)[0]
  assert.equal(tileAt(after, 10, 10), tileAt(before, 10, 10), 'an Empty tile of the island keeps the sea under it')
  assert.notEqual(tileAt(after, 12, 12), tileAt(before, 12, 12), 'a grass tile replaces the sea')
  assert.equal(tileAt(after, 40, 40), tileAt(before, 40, 40))
  const [layer] = collisionLayersIn(placed.layers)
  assert.deepEqual(layer.landmarks ?? [], world.layers.flatMap((l) => ('landmarks' in l ? (l.landmarks ?? []) : [])), 'stamping adds no landmarks')
  const past = (COLLISION_CHUNK + 8) * 32
  const far = cellsOf(world).filter((c) => c.site.x > past && c.site.y > past).map((c) => c.id)
  assert.ok(far.length > 0)
  const kept = new Set(cellsOf(placed).map((c) => c.id))
  assert.ok(far.every((id) => kept.has(id)), 'cells far from the island keep their ids')
  assert.ok(cellsOf(placed).some((c) => c.domain === 'land'), 'the island gets land cells')
})

test('a map with two map layers keeps each one its own cells, each read in its own space', async () => {
  const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
  const { changeLayer } = await import('../src/shared/maps')
  const grass = mapGenMaterialRegistry.get('grass')!
  const sea = mapGenMaterialRegistry.get('sea_water')!
  const ocean = blankMap(16, 16, 1)
  ocean.tiles.fill(sea.code)
  const land = blankMap(8, 8, 1)
  land.tiles.fill(grass.code)
  const outer = completeMapLayer('World', 16, 16)
  const cave = completeMapLayer('Cave', 8, 8)
  const draft: MapData = { id: 'm', name: 'M', tile: { w: 32, h: 32 }, tilesets: [PALETTE], layers: [outer, cave], updatedAt: 0 }
  const once = (await bakeMap({ map: draft, generated: resultSource({ map: ocean, anchors: null, terrains: {}, goBetween: true, name: 'Ocean' }), into: outer.id, label: 'World', terrain, tileset: PALETTE })).map
  const both = (await bakeMap({ map: once, generated: resultSource({ map: land, anchors: null, terrains: {}, goBetween: true, name: 'Cave' }), into: cave.id, label: 'Cave', terrain, tileset: PALETTE })).map
  const [world, inner] = collisionLayersIn(both.layers)
  assert.deepEqual(gridCells(world.cells!).map((c) => c.id).sort(), gridCells(collisionLayersIn(once.layers)[0].cells!).map((c) => c.id).sort(), 'baking the cave leaves the world map cells alone')
  const caveLand = gridCells(inner.cells!).filter((c) => c.domain === 'land')
  assert.ok(caveLand.length > 0 && caveLand.every((c) => c.outline.every((p) => p.x >= 0 && p.x <= 256 && p.y >= 0 && p.y <= 256)), 'the cave keeps its cells in its own pixels')
  const here = { x: 2 * 32, y: 2 * 32 }
  const caveCells = MapCells.of(mapSpace(both, inner.id))
  const worldCells = MapCells.of(mapSpace(both, world.id))
  assert.equal(caveCells.at(here)?.domain, 'land', 'the cave reads its own cells')
  assert.equal(caveCells.layerAt(here), inner.id)
  assert.equal(worldCells.at(here)?.domain, 'water', 'the world, at the same point, reads only its own')
  assert.equal(worldCells.layerAt(here), world.id)
  assert.equal(caveCells.layerOf(caveCells.at(here)!.id), inner.id)
  assert.ok(caveCells.all().every((c) => !worldCells.find(c.id)), 'no cell of one space is read in the other')
  const without = { ...both, layers: changeLayer(both.layers, inner.id, () => null) }
  assert.deepEqual(MapCells.of(mapSpace(without, world.id)).all().map((c) => c.id).sort(), worldCells.all().map((c) => c.id).sort(), 'removing a map layer leaves the other its cells')
})

test('cell edits work on the map layer a cell is on, in its own pixels', async () => {
  const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
  const { splitMapCell, withCellEdit } = await import('../src/shared/game/cells/mapCellEdits')
  const { regenerateMapCells } = await import('../src/shared/mapBake')
  const land = blankMap(8, 8, 1)
  land.tiles.fill(mapGenMaterialRegistry.get('grass')!.code)
  const cave = completeMapLayer('Cave', 8, 8)
  const draft: MapData = { id: 'm', name: 'M', tile: { w: 32, h: 32 }, tilesets: [PALETTE], layers: [completeMapLayer('World', 16, 16), cave], updatedAt: 0 }
  const map = (await bakeMap({ map: draft, generated: resultSource({ map: land, anchors: null, terrains: {}, goBetween: true, name: 'Cave' }), into: cave.id, label: 'Cave', terrain, tileset: PALETTE })).map
  const space = mapSpace(map, cave.id)
  const cell = MapCells.of(space).at({ x: 100, y: 100 })!
  const edit = splitMapCell(space, cell.id, { x: cell.site.x, y: 0 }, { x: cell.site.x, y: 256 })
  assert.deepEqual(Object.keys(edit.cells), [cave.id])
  const split = MapCells.of(mapSpace(withCellEdit(map, edit), cave.id))
  assert.ok(split.find(cell.id) === null && edit.made.every((id) => split.find(id)))
  const whole = await regenerateMapCells(space, terrain, null)
  assert.deepEqual(Object.keys(whole.cells), [cave.id], 'only the space asked for is remade')
  await assert.rejects(regenerateMapCells(space, terrain, { x: 400, y: 400, w: 50, h: 50 }), /no map there/)
})

test('stored cells move onto the map they were made for', async () => {
  const { convertMapCells } = await import('../src/engine/conversions/trees/mapCells')
  const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
  const land = blankMap(8, 8, 1)
  land.tiles.fill(mapGenMaterialRegistry.get('grass')!.code)
  const blank: MapData = { id: 'm', name: 'M', tile: { w: 32, h: 32 }, tilesets: [PALETTE], layers: [completeMapLayer('M', 8, 8)], updatedAt: 0 }
  const baked = (await bakeMap({ map: blank, generated: resultSource({ map: land, anchors: null, terrains: {}, goBetween: true, name: 'M' }), label: 'M', terrain, tileset: PALETTE })).map
  const [layer] = collisionLayersIn(baked.layers)
  const { cells, ...bare } = layer
  const loose = { ...baked, layers: bare.layers, subdivision: cells }
  const kept = { ...baked, layers: [bare], subdivision: cells }
  const world = { map: 'm', instance: kept, cellRegions: { [gridCells(cells!)[0].id]: 'north' } }
  const out = convertMapCells({ maps: [loose, world] })
  assert.equal(out.count, 2)
  assert.deepEqual(out.unplaced, [])
  const [movedLoose, movedWorld] = (out.value as { maps: [Record<string, unknown>, { instance: Record<string, unknown>; cellRegions: unknown }] }).maps
  assert.equal(movedLoose.subdivision, undefined)
  const wrapped = collisionLayersIn(movedLoose.layers as MapData['layers'])
  assert.equal(wrapped.length, 1, 'a map with no complete map gets one holding all it had')
  assert.deepEqual(wrapped[0].cells, cells)
  assert.deepEqual(collisionLayersIn(movedWorld.instance.layers as MapData['layers'])[0].cells, cells)
  assert.deepEqual(movedWorld.cellRegions, world.cellRegions, 'regions stay on their cells')
  assert.equal(convertMapCells(out.value).count, 0, 'converting again changes nothing')
  const two = { ...baked, layers: [bare, completeMapLayer('Other', 8, 8)], subdivision: cells }
  assert.deepEqual(convertMapCells(two).unplaced, ['m'], 'cells it cannot place are listed, never guessed')
})

test('cells are kept compactly, and only the chunks read are made into cells', async () => {
  const { CellGrid } = await import('../src/shared/game/cells/CellGrid')
  const grass = mapGenMaterialRegistry.get('grass')!
  const sea = mapGenMaterialRegistry.get('sea_water')!
  const value = blankMap(128, 128, 1)
  for (let i = 0; i < value.tiles.length; i++) value.tiles[i] = (i % 128) + Math.floor(i / 128) < 128 ? sea.code : grass.code
  const draft: MapData = { id: 'm', name: 'M', tile: { w: 32, h: 32 }, tilesets: [PALETTE], layers: [], updatedAt: 0 }
  const grid = gridOf((await bakeMap({ map: draft, generated: resultSource({ map: value, anchors: null, terrains: {}, goBetween: true, name: 'Big' }), label: 'Big', terrain, tileset: PALETTE })).map)
  const chunks = Object.values(grid.chunks)
  const corners = chunks.reduce((n, c) => n + c.corners.length / 2, 0)
  const ringCorners = chunks.reduce((n, c) => n + c.cells.reduce((m, cell) => m + cell.rings.reduce((k, r) => k + r.length, 0), 0), 0)
  assert.ok(corners < ringCorners / 2, `each corner is kept once: ${corners} corners for ${ringCorners} ring corners`)
  const compact = JSON.stringify(grid).length
  const loose = JSON.stringify(Object.values(grid.chunks).flatMap((c) => c.cells.map((cell) => ({ ...cell, rings: cell.rings.map((r) => r.map((i) => ({ x: c.corners[2 * i], y: c.corners[2 * i + 1] }))) })))).length
  assert.ok(compact < loose * 0.7, `kept in ${compact} bytes, ${loose} with a copy of every corner per cell`)
  const reader = CellGrid.from(grid)
  assert.ok(reader.at({ x: 100 * 32, y: 100 * 32 }))
  assert.equal(reader.chunksRead, 1, 'finding the cell at a point reads one chunk of 16')
})

test('cells kept by chunk the old way, with every corner per cell, are kept compactly', async () => {
  const { convertMapCells } = await import('../src/engine/conversions/trees/mapCells')
  const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
  const land = blankMap(8, 8, 1)
  land.tiles.fill(mapGenMaterialRegistry.get('grass')!.code)
  const blank: MapData = { id: 'm', name: 'M', tile: { w: 32, h: 32 }, tilesets: [PALETTE], layers: [completeMapLayer('M', 8, 8)], updatedAt: 0 }
  const baked = (await bakeMap({ map: blank, generated: resultSource({ map: land, anchors: null, terrains: {}, goBetween: true, name: 'M' }), label: 'M', terrain, tileset: PALETTE })).map
  const cells = gridOf(baked)
  const old = { version: 2, parameters: cells.parameters, chunks: Object.fromEntries(Object.keys(cells.chunks).map((key) => [key, MapCells.from(cells).all()])) }
  const [layer] = collisionLayersIn(baked.layers)
  const out = convertMapCells({ ...baked, layers: [{ ...layer, cells: old }] })
  assert.equal(out.count, 1)
  const moved = collisionLayersIn((out.value as MapData).layers)[0].cells!
  assert.equal(moved.version, 3)
  assert.deepEqual(MapCells.from(moved).all().map((c) => c.id).sort(), MapCells.from(cells).all().map((c) => c.id).sort())
  assert.equal(convertMapCells(out.value).count, 0)
})

test('a stamp turned, mirrored and scaled keeps every cell whole', async () => {
  const { transformMap } = await import('../src/shared/graphTypes')
  const map = blankMap(3, 2, 1)
  map.tiles.set([1, 2, 3, 4, 5, 6])
  const turned = transformMap(map, { turns: 1, flip: false, scale: 1 })
  assert.deepEqual([turned.width, turned.height, [...turned.tiles]], [2, 3, [4, 1, 5, 2, 6, 3]])
  const mirrored = transformMap(map, { turns: 0, flip: true, scale: 1 })
  assert.deepEqual([...mirrored.tiles], [3, 2, 1, 6, 5, 4])
  const doubled = transformMap(map, { turns: 0, flip: false, scale: 2 })
  assert.deepEqual([doubled.width, doubled.height, [...doubled.tiles.slice(0, 6)]], [6, 4, [1, 1, 2, 2, 3, 3]])
})

test('a changing mutation updates Wangset blend tiles on unchanged neighbors whose border changed', async () => {
  const { placeGenerated } = await import('../src/shared/mapBake')
  const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
  const { groundTilesIn } = await import('../src/shared/mapGen/writeMap')
  const sand = mapGenMaterialRegistry.get('sand')!
  const grass = mapGenMaterialRegistry.get('grass')!
  const snow = mapGenMaterialRegistry.get('snow')!

  // Minimal 3-terrain Wangset atlas: sand (1), grass (2), snow (3), with distinct transition tiles
  const wangAtlas = {
    version: 2 as const,
    mode: 'grid' as const,
    margin: 0,
    spacing: 0,
    bleedInset: 0,
    grid: { w: 32, h: 32, cols: 8, rows: 2 },
    sprites: [],
    materialTerrains: { sand: 'sand', grass: 'grass', snow: 'snow' },
    blendSets: [
      {
        id: 'test-wang',
        name: 'Test Wang',
        type: 'corner' as const,
        colors: [
          { name: 'sand', color: '#c8a86b', tile: 0 },
          { name: 'grass', color: '#3b8c4a', tile: 1 },
          { name: 'snow', color: '#eef4ff', tile: 2 }
        ],
        tiles: [
          { tileid: 0, wangid: [0, 1, 0, 1, 0, 1, 0, 1] }, // pure sand
          { tileid: 1, wangid: [0, 2, 0, 2, 0, 2, 0, 2] }, // pure grass
          { tileid: 2, wangid: [0, 3, 0, 3, 0, 3, 0, 3] }, // pure snow
          // sand on left (TL=1, BL=1), grass on right (TR=2, BR=2)
          { tileid: 3, wangid: [0, 2, 0, 2, 0, 1, 0, 1] },
          // sand on left (TL=1, BL=1), snow on right (TR=3, BR=3)
          { tileid: 4, wangid: [0, 3, 0, 3, 0, 1, 0, 1] }
        ]
      }
    ]
  }
  const wangTerrain = { ...terrain, atlas: () => wangAtlas }
  const side = 8
  const baseMap = blankMap(side, side, 1)
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      baseMap.tiles[y * side + x] = x < 4 ? sand.code : grass.code
    }
  }
  const blank = completeMapLayer('World', side, side)
  const draft: MapData = { id: 'm', name: 'M', tile: { w: 32, h: 32 }, tilesets: [PALETTE], layers: [blank], updatedAt: 0 }
  const world = (
    await bakeMap({
      map: draft,
      generated: resultSource({ map: baseMap, anchors: null, terrains: {}, goBetween: false, name: 'Base' }),
      label: 'Base',
      terrain: wangTerrain,
      tileset: PALETTE
    })
  ).map

  // Mutation: grass -> snow, sand stays sand
  const mutatedMap = blankMap(side, side, 1)
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      mutatedMap.tiles[y * side + x] = x < 4 ? sand.code : snow.code
    }
  }
  const mutatedResult = { map: mutatedMap, anchors: null, terrains: {}, goBetween: false, name: 'Cold Front' }
  const expectedGids = groundTilesIn(mutatedResult, wangAtlas)({ column: 0, row: 0, columns: side, rows: side }).groundTiles

  const placed = await placeGenerated({
    map: world,
    generated: mutatedResult,
    column: 0,
    row: 0,
    tileset: PALETTE,
    terrain: wangTerrain,
    changing: true
  })

  const after = tileLayersIn(collisionLayersIn(placed.layers)[0].layers)[0]
  // Unchanged sand cell at x=3 borders the mutated grass->snow cell at x=4; its Wangset tile must update to match expectedGids
  assert.equal(tileAt(after, 3, 3), expectedGids[3 * side + 3], 'unchanged sand neighbor gets the new sand-to-snow Wangset blend tile')
  assert.equal(tileAt(after, 4, 3), expectedGids[3 * side + 4], 'mutated snow cell gets its new tile')
})

test('stamping a generated island with ignoreWater skips liquid tiles and blends seamlessly into existing ocean', async () => {
  const { placeGenerated } = await import('../src/shared/mapBake')
  const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
  const sea = mapGenMaterialRegistry.get('sea_water')!
  const grass = mapGenMaterialRegistry.get('grass')!
  const side = 12
  const ocean = blankMap(side, side, 1)
  ocean.tiles.fill(sea.code)
  const blank = completeMapLayer('Ocean', side, side)
  const draft: MapData = { id: 'm', name: 'M', tile: { w: 32, h: 32 }, tilesets: [PALETTE], layers: [blank], updatedAt: 0 }
  const world = (await bakeMap({ map: draft, generated: resultSource({ map: ocean, anchors: null, terrains: {}, goBetween: true, name: 'Ocean' }), label: 'Ocean', terrain, tileset: PALETTE })).map

  // Stamp: 6x6 map filled with sea_water around a 2x2 grass island in the middle
  const islandStamp = blankMap(6, 6, 1)
  islandStamp.tiles.fill(sea.code)
  for (let y = 2; y < 4; y++) for (let x = 2; x < 4; x++) islandStamp.tiles[y * 6 + x] = grass.code

  const before = tileLayersIn(collisionLayersIn(world.layers)[0].layers)[0]
  const placed = await placeGenerated({
    map: world,
    generated: { map: islandStamp, anchors: null, terrains: {}, goBetween: true, name: 'Island' },
    column: 3,
    row: 3,
    tileset: PALETTE,
    terrain,
    ignoreWater: true
  })
  const after = tileLayersIn(collisionLayersIn(placed.layers)[0].layers)[0]

  // Stamp's corner sea_water tile (3, 3) did not overwrite the existing ocean; island center (5, 5) became grass
  assert.equal(tileAt(after, 3, 3), tileAt(before, 3, 3), 'liquid corner of stamp preserves existing ocean')
  assert.notEqual(tileAt(after, 5, 5), tileAt(before, 5, 5), 'land center of stamp places grass')
})
