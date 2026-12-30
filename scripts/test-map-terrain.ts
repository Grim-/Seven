import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { MapLayerData, MapSpace, TileLayerData, Tileset } from '../src/shared/maps'
import { chunkedTiles } from '../src/shared/mapLayers/tileGrid'
import { COLLISION_CHUNK as C } from '../src/shared/mapLayers/chunk'
import type { TerrainSource } from '../src/shared/game/mapTerrain'
import type { SpriteAtlasMeta } from '../src/shared/spriteAtlas'
import { bundledAtlas } from '../src/engine/maps/bundledAtlas'
import { BUNDLED_SHEET } from './support/bakedMap'

const { ANY_ZOOM } = await import('../src/shared/maps')
const { mapSpace } = await import('../src/shared/mapLayers/completeMap')
const { mapTerrain, terrainShares } = await import('../src/shared/game/mapTerrain')
const { cellSizes, generateSubdivision } = await import('../src/shared/game/subdivision')
const { tileAt, tileGrid, tileRect, tileTerrainOf } = await import('../src/shared/spriteAtlas')
const { MapCells } = await import('../src/shared/game/cells/MapCells')

const GRASS = 1
const FOREST = 2
const SEA = 3

const atlas: SpriteAtlasMeta = { mode: 'grid', margin: 0, spacing: 0, bleedInset: 0, sprites: [], tileTerrain: { 1: 'forest', 2: 'sea' }, terrainDefault: 'grass' }
const groups: Record<string, string> = { grass: 'land', forest: 'land', sea: 'water' }
const source: TerrainSource = { atlas: (id) => (id === 'ground.png' ? atlas : undefined), terrainType: (id) => (groups[id] ? { id, label: id, group: groups[id] } : null) }
const tileset: Tileset = { id: 'ts', name: 'Ground', image: 'ground.png', first: 1, tile: { w: 16, h: 16 }, columns: 4, count: 4, margin: 0, spacing: 0 }
const base = { visible: true, opacity: 1, offset: { x: 0, y: 0 }, zoom: ANY_ZOOM }

function world(columns: number, rows: number, paint: (column: number, row: number) => number, over?: (column: number, row: number) => number): MapSpace {
  const layer = (id: string, at: (c: number, r: number) => number): TileLayerData => ({
    ...base, id, name: id, kind: 'tiles', chunks: chunkedTiles(columns, rows, Array.from({ length: columns * rows }, (_, i) => at(i % columns, Math.floor(i / columns))))
  })
  const map: MapLayerData = { ...base, id: 'map', name: 'Map', kind: 'map', area: { column: 0, row: 0, columns, rows }, layers: over ? [layer('ground', paint), layer('top', over)] : [layer('ground', paint)], collision: { types: [], chunks: {} } }
  return mapSpace({ id: 'm', name: 'M', tile: { w: 16, h: 16 }, tilesets: [tileset], layers: [map], updatedAt: 0 }, map.id)
}

test("each tile's terrain type comes from its tileset picture, and the top tile on a spot decides", () => {
  const terrain = mapTerrain(world(4, 1, (c) => [GRASS, FOREST, SEA, GRASS][c], (c) => (c === 3 ? SEA : 0)), source)!
  const types = [0, 1, 2, 3].map((c) => terrain.grid.at(c, 0))
  assert.deepEqual(types.map((i) => terrain.types[i]), ['grass', 'forest', 'sea', 'sea'])
  assert.deepEqual(types.map((i) => terrain.groups[i]), ['land', 'land', 'water', 'water'])
  assert.deepEqual(terrainShares(terrain), [{ group: 'land', percent: 50 }, { group: 'water', percent: 50 }])
})

test('a tile whose terrain type is not defined has none', () => {
  const unknown: TerrainSource = { ...source, terrainType: () => null }
  const terrain = mapTerrain(world(2, 1, () => GRASS), unknown)!
  assert.deepEqual(terrainShares(terrain), [{ group: '', percent: 100 }])
})

test('cells are largest where one terrain type lies, and halve towards where types meet', () => {
  const plain = world(64, 64, () => GRASS)
  const { coarse, fine } = cellSizes(plain)
  assert.ok(fine < coarse && fine >= 16)
  const field = generateSubdivision(plain, source)
  // The types meet inside the largest cells (two tiles across here), not along their edges.
  const coast = generateSubdivision(world(64, 64, (c) => (c < 31 ? GRASS : SEA)), source)
  const woods = generateSubdivision(world(64, 64, (c) => (c < 31 ? GRASS : FOREST)), source)
  assert.ok(MapCells.from(coast).count > MapCells.from(field).count)
  assert.ok(MapCells.from(woods).count > MapCells.from(field).count, 'two types of one group still need finer cells where they meet')
  assert.equal(coast.parameters.spacing, fine)
})

test('the largest cells are a fortieth of the map, and never more than a quarter of a chunk across', () => {
  const small = world(1, 1, () => GRASS)
  const sized = (side: number): MapSpace => ({ ...small, layers: small.layers.map((l) => ({ ...(l as MapLayerData), area: { column: 0, row: 0, columns: side, rows: side } })) })
  const tiles = (side: number) => cellSizes(sized(side)).coarse / 16
  assert.ok(tiles(500) >= 12 && tiles(500) <= 14, `${tiles(500)} tiles`)
  assert.equal(tiles(4096), C / 4)
})

test('no cell crosses from one group into another', () => {
  const map = world(48, 48, (c, r) => (c + r < 50 ? GRASS : SEA))
  const sub = generateSubdivision(map, source)
  assert.deepEqual(new Set(MapCells.from(sub).all().map((c) => c.domain)), new Set(['land', 'water', '']), 'what a chunk has past the edge is cells of its own')
  for (let r = 0; r < 48; r++) {
    for (let c = 0; c < 48; c++) assert.equal(MapCells.from(sub).at({ x: c * 16 + 8, y: r * 16 + 8 })?.domain, c + r < 50 ? 'land' : 'water')
  }
})

test('a grid finds the tile under a point, and says where each tile sits', () => {
  const grid = tileGrid(70, 36, { tileW: 16, tileH: 16, margin: 1, spacing: 2 })
  assert.deepEqual([grid.cols, grid.rows], [3, 2])
  assert.equal(tileAt(grid, 1, 1), 0)
  assert.equal(tileAt(grid, 17.5, 5), null, 'between tiles')
  assert.equal(tileAt(grid, 19, 19), 4)
  assert.deepEqual(tileRect(grid, 4), { x: 19, y: 19, w: 16, h: 16 })
})

test('the bundled tileset ships its water tiles as water and every other tile as land', () => {
  const bundled = bundledAtlas(BUNDLED_SHEET)
  assert.equal(tileTerrainOf(bundled, 28), 'water')
  assert.equal(tileTerrainOf(bundled, 20917), 'water')
  assert.equal(tileTerrainOf(bundled, 0), 'land')
})

test('terrain reads only the chunks the ground keeps, and the rest of the map counts as no terrain', () => {
  const ground: TileLayerData = { ...base, id: 'ground', name: 'ground', kind: 'tiles', chunks: { '0,0': Array.from({ length: C * C }, () => SEA) } }
  const layer: MapLayerData = { ...base, id: 'map', name: 'Map', kind: 'map', area: { column: 0, row: 0, columns: 3 * C, rows: C }, layers: [ground], collision: { types: [], chunks: {} } }
  const map = mapSpace({ id: 'm', name: 'M', tile: { w: 16, h: 16 }, tilesets: [tileset], layers: [layer], updatedAt: 0 }, layer.id)
  const terrain = mapTerrain(map, source)!
  assert.deepEqual([...terrain.grid.keys()], ['0,0'])
  assert.equal(terrain.types[terrain.grid.at(5, 5)], 'sea')
  assert.deepEqual(terrainShares(terrain), [{ group: '', percent: 67 }, { group: 'water', percent: 33 }])
})

test('terrain types and collision types are discovered defs, not library Kinds', async () => {
  const { catalogFrom, defTypes, emptyCatalogData } = await import('../src/shared/game/defs')
  const { listCollisionTypes } = await import('../src/shared/game/collisionTypes')
  const { listTerrainTypes } = await import('../src/shared/game/terrainTypes')
  const kindTypes = defTypes().map((t) => t.type)
  assert.ok(!kindTypes.includes('collision_type'), 'collision_type must not be registered as a library Kind')
  assert.ok(!kindTypes.includes('terrain_type'), 'terrain_type must not be registered as a library Kind')
  assert.deepEqual(listCollisionTypes().map((c) => c.id), ['always', 'when_allowed', 'never'])
  assert.deepEqual(listTerrainTypes().map((t) => t.id), ['land', 'water'])
  const catalog = catalogFrom(emptyCatalogData())
  assert.equal(catalog.collisionType('always')?.passage, 'passable')
  assert.equal(catalog.collisionType('when_allowed')?.passage, 'conditional')
  assert.equal(catalog.collisionType('never')?.passage, 'never')
  assert.equal(catalog.terrainType('land')?.group, 'land')
  assert.equal(catalog.terrainType('water')?.group, 'water')
})
