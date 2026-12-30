/**
 * A map's area may start left of and above its tile 0,0, and grow any way without moving or changing what is in it:
 * `npx tsx --tsconfig tsconfig.node.json --test scripts/test-map-growth.ts`.
 */
import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { TileArea } from '../src/shared/mapLayers/collision'
import type { CreatureSpawner, MapData, MapLayerData, MapSpace, SpaceLists, TileLayerData, Tileset, WorldMapUse } from '../src/shared/maps'
import type { MapSubdivision } from '../src/shared/game/geography'
import type { TerrainSource } from '../src/shared/game/mapTerrain'
import type { SpriteAtlasMeta } from '../src/shared/spriteAtlas'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-map-growth-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

const { ANY_ZOOM, cleanMap } = await import('../src/shared/maps')
const { areaFrom0, areaHolds, checkArea } = await import('../src/shared/mapLayers/area')
const { COLLISION_CHUNK: C, MAP_REACH, chunkCorner, chunkKeyAt, chunkNumber, chunkOf, chunkSlot, readChunkKey, tileNumber, tileOf } = await import('../src/shared/mapLayers/chunk')
const { TileWriter, eachTile, tileAt, trimmedChunks } = await import('../src/shared/mapLayers/tileGrid')
const { keptIn } = await import('../src/shared/mapLayers/tilesKept')
const { completeMapLayer, growTo, mapSpace } = await import('../src/shared/mapLayers/completeMap')
const { TileFlood } = await import('../src/shared/mapLayers/tileFlood')
const { overviewChildren, overviewKeyOf, overviewKeysOver, overviewLevels, overviewPlace } = await import('../src/shared/mapLayers/overview')
const { areaHolding } = await import('../src/shared/mapLayers/area')
const { withTilesEdited } = await import('../src/shared/mapLayers/completeMap')
const { grownToHold, worldMapGrown } = await import('../src/shared/mapLayers/grownToHold')
const { cellSizes, generateSubdivision, sizesOfCells } = await import('../src/shared/game/subdivision')
const { MapCells } = await import('../src/shared/game/cells/MapCells')
const { CellGrid } = await import('../src/shared/game/cells/CellGrid')
const { moveMapBorder, withCellEdit } = await import('../src/shared/game/cells/mapCellEdits')
const { contentArea, trimPlan, trimmedTo, untrimmed }= await import('../src/shared/mapLayers/trim')
const { withCollisionPainted } = await import('../src/shared/mapLayers/paintCollision')
const { trimStep } = await import('../src/shared/game/cells/useCellSteps')
const { doorMarks } = await import('../src/shared/game/doorMarks')
const { objectLayerFrom } = await import('../src/shared/game/mapObjects')
const { makeMissingCells, missingCellAreas }= await import('../src/shared/game/cells/missingCells')
const { applyWangPaint } = await import('../src/renderer/src/components/maps/wangAutoTile')

const GRASS = 1
const SEA = 2
const atlas: SpriteAtlasMeta = { mode: 'grid', margin: 0, spacing: 0, bleedInset: 0, sprites: [], tileTerrain: { 1: 'sea' }, terrainDefault: 'grass' }
const groups: Record<string, string> = { grass: 'land', sea: 'water' }
const source: TerrainSource = { atlas: () => atlas, terrainType: (id) => (groups[id] ? { id, label: id, group: groups[id] } : null) }
const tileset: Tileset = { id: 'ts', name: 'Ground', image: 'ground.png', first: 1, tile: { w: 16, h: 16 }, columns: 2, count: 2, margin: 0, spacing: 0 }
const base = { visible: true, opacity: 1, offset: { x: 0, y: 0 }, zoom: ANY_ZOOM }

/** Forty tiles each way, from -40,-20: grass left of 0, sea from 0 on. */
const AREA: TileArea = { column: -40, row: -20, columns: 80, rows: 40 }

/** The same shore, reaching a little into the second chunk each side of 0. */
const LONG: TileArea = { column: -C - 8, row: -20, columns: 2 * C + 16, rows: 40 }

function groundLayer(area: TileArea, paint: (column: number, row: number) => number): TileLayerData {
  const empty: TileLayerData = { ...base, id: 'ground', name: 'Ground', kind: 'tiles', chunks: {} }
  const writer = new TileWriter(empty, area)
  for (let row = area.row; row < area.row + area.rows; row++) {
    for (let column = area.column; column < area.column + area.columns; column++) writer.set(column, row, paint(column, row))
  }
  return writer.done(empty)
}

function shore(area: TileArea = AREA): MapData {
  const ground = groundLayer(area, (column) => (column < 0 ? GRASS : SEA))
  const land: MapLayerData = { ...base, id: 'land', name: 'Land', kind: 'map', area,layers: [ground], collision: { types: [], chunks: {} } }
  return { id: 'm', name: 'Shore', tile: { w: 16, h: 16 }, tilesets: [tileset], layers: [land], updatedAt: 0 }
}

const landOf = (map: { layers: readonly unknown[] }) => map.layers[0] as MapLayerData
const groundOf = (map: { layers: readonly unknown[] }) => landOf(map).layers[0] as TileLayerData

test('every tile and chunk has a number of its own, read back the same, up to the reach on every side', () => {
  const ends = [-MAP_REACH, -C - 1, -C, -1, 0, 1, C - 1, C, MAP_REACH - 1]
  const tiles = new Set<number>()
  const chunks = new Set<number>()
  for (const row of ends) {
    for (const column of ends) {
      const tile = tileNumber(column, row)
      assert.ok(Number.isSafeInteger(tile) && tile >= 0)
      assert.deepEqual(tileOf(tile), [column, row])
      tiles.add(tile)
      const [cx, cy] = [Math.floor(column / C), Math.floor(row / C)]
      assert.deepEqual(chunkOf(chunkNumber(cx, cy)), [cx, cy])
      chunks.add(chunkNumber(cx, cy))
      const [left, top] = chunkCorner(chunkKeyAt(column, row))
      assert.equal((row - top) * C + column - left, chunkSlot(column, row), 'a tile counts from its chunk’s corner')
    }
  }
  assert.equal(tiles.size, ends.length ** 2)
  assert.equal(chunks.size, new Set(ends.map((n) => Math.floor(n / C))).size ** 2)
})

test('a chunk key is two whole numbers within the reach, written one way only', () => {
  const reach = MAP_REACH / C
  assert.deepEqual(readChunkKey(`-1,${-reach}`), [-1, -reach])
  assert.deepEqual(readChunkKey(`${reach - 1},0`), [reach - 1, 0])
  for (const bad of ['-0,0', '0,-0', '01,0', '1e9,0', '../x', '1.5,0', `${reach},0`, `0,${-reach - 1}`, '1,2,3', ' 1,2', '', '+1,0']) {
    assert.equal(readChunkKey(bad), null, `"${bad}" is refused`)
  }
})

test('an area is whole tiles, at least one, inside the reach', () => {
  checkArea({ column: -MAP_REACH, row: -MAP_REACH, columns: MAP_REACH * 2, rows: MAP_REACH * 2 }, 'Land')
  assert.throws(() => checkArea({ column: -MAP_REACH - 1, row: 0, columns: 5, rows: 5 }, 'Land'), /further than a map can/)
  assert.throws(() => checkArea({ column: 0, row: MAP_REACH, columns: 1, rows: 1 }, 'Land'), /further than a map can/)
  assert.throws(() => checkArea({ column: 0.5, row: 0, columns: 5, rows: 5 }, 'Land'), /no sound area/)
  assert.throws(() => checkArea({ column: 0, row: 0, columns: 0, rows: 5 }, 'Land'), /no sound area/)
})

test('a map made with a size and no area is refused, saying why', () => {
  const { area: _none, ...land } = landOf(shore())
  assert.throws(() => cleanMap({ ...shore(), layers: [{ ...land, columns: 80, rows: 40 }] }, 'm'), /made by an earlier Seven/)
  assert.deepEqual(landOf(cleanMap(shore(), 'm')).area, AREA, 'one with an area reads back as it is')
})

test('tiles left of and above 0,0 are written, read, listed and trimmed as any others', () => {
  const ground = groundLayer(LONG, (column) => (column < 0 ? GRASS : SEA))
  assert.deepEqual(Object.keys(ground.chunks).sort(), ['-1,-1', '-1,0', '-2,-1', '-2,0', '0,-1', '0,0', '1,-1', '1,0'])
  assert.equal(tileAt(ground, LONG.column, -20), GRASS)
  assert.equal(tileAt(ground, LONG.column - 1, -20), 0)
  assert.equal(tileAt(ground, 0, -20), SEA)
  let seen = 0
  eachTile(ground, (column, row, gid) => {
    assert.ok(areaHolds(LONG, column, row))
    assert.equal(gid, column < 0 ? GRASS : SEA)
    seen++
  })
  assert.equal(seen, LONG.columns * LONG.rows)
  const cut = trimmedChunks(ground.chunks, keptIn({ column: -5, row: -5, columns: 10, rows: 10 }))
  assert.deepEqual(Object.keys(cut).sort(), ['-1,-1', '-1,0', '0,-1', '0,0'])
  assert.equal(tileAt({ chunks: cut }, -5, -5), GRASS)
  assert.equal(tileAt({ chunks: cut }, -6, -5), 0)
})

test('growing any way changes only the area: every chunk, cell and layer stays the same object, where it was', () => {
  const plain = shore()
  const cells = generateSubdivision(mapSpace(plain, 'land'), source)
  const map: MapData = { ...plain, layers: [{ ...landOf(plain), cells }] }
  const space = mapSpace(map, 'land')
  const ids = MapCells.of(space).all().map((c) => c.id).sort()
  const ways: [string, TileArea, TileArea][] = [
    ['left', { column: -100, row: 0, columns: 1, rows: 1 }, { column: -100, row: -20, columns: 140, rows: 40 }],
    ['up', { column: 0, row: -90, columns: 1, rows: 1 }, { column: -40, row: -90, columns: 80, rows: 110 }],
    ['right', { column: 99, row: 0, columns: 1, rows: 1 }, { column: -40, row: -20, columns: 140, rows: 40 }],
    ['down', { column: 0, row: 59, columns: 1, rows: 1 }, { column: -40, row: -20, columns: 80, rows: 80 }]
  ]
  for (const [way, tiles, area] of ways) {
    const grown: MapSpace = growTo(space, tiles)
    assert.deepEqual(landOf(grown).area, area, way)
    assert.equal(landOf(grown).layers, landOf(space).layers, `growing ${way} leaves the layers alone`)
    assert.equal(landOf(grown).cells, cells, `growing ${way} leaves the cells alone`)
    assert.equal(landOf(grown).collision, landOf(space).collision)
    assert.deepEqual(MapCells.of(grown).all().map((c) => c.id).sort(), ids)
    assert.equal(tileAt(groundOf(grown), -40, -20), GRASS, 'a tile is still where it was')
  }
  assert.equal(growTo(space, { column: -40, row: -20, columns: 3, rows: 3 }), space, 'tiles it already holds change nothing')
  assert.throws(() => growTo(space, { column: MAP_REACH, row: 0, columns: 1, rows: 1 }), /further than a map can/)
})

test('cutting a map back leaves a map layer inside it the size it is', () => {
  const plain = shore()
  const cellar = completeMapLayer('Cellar', 8, 8)
  const map: MapData = { ...plain, layers: [{ ...landOf(plain), layers: [...landOf(plain).layers, cellar] }] }
  const sized = trimmedTo(map, 'land', areaFrom0(200, 100))
  assert.deepEqual(landOf(sized).area, areaFrom0(40, 20))
  assert.equal(landOf(sized).layers[1], cellar)
  assert.equal(tileAt(groundOf(sized), -1, 0), 0, 'its own tiles past the new area go')
  assert.equal(tileAt(groundOf(sized), 1, 0), SEA)
})

test('cells follow the terrain on both sides of 0,0', () => {
  const map = shore()
  const cells = MapCells.from(generateSubdivision(mapSpace(map, 'land'), source))
  assert.equal(cells.at({ x: -39.5 * 16, y: -19.5 * 16 })?.domain, 'land')
  assert.equal(cells.at({ x: -8, y: -8 })?.domain, 'land')
  assert.equal(cells.at({ x: 8, y: -8 })?.domain, 'water')
  assert.equal(cells.at({ x: 8, y: 8 })?.domain, 'water')
})

test('a flood crosses 0,0 and stops at the area', () => {
  const ground = groundOf(shore())
  const all = new TileFlood(AREA, -40, -20, () => true, () => true)
  assert.equal(all.tiles.length, 80 * 40)
  const grass = new TileFlood(AREA, -1, -1, (column, row) => tileAt(ground, column, row) === GRASS, () => true)
  assert.equal(grass.tiles.length, 40 * 40)
  assert.ok(grass.tiles.every((tile) => tileOf(tile)[0] < 0))
})

test('a walk crosses 0,0 round a wall, and growing the map gives the same walk', async () => {
  const { findPath, walkingNav } = await import('../src/shared/game/nav')
  const { catalogData, catalogFrom, defTypes, starterDefs } = await import('../src/shared/game/defs')
  const catalog = catalogFrom(catalogData(Object.fromEntries(defTypes().map((t) => [t.type, starterDefs(t)]))))
  const area: TileArea = { column: -40, row: -100, columns: 80, rows: 104 }
  const plain = shore()
  // A wall down column -10, open only at row -98.
  const wall = groundLayer(area, (column, row) => (column === -10 && row !== -98 ? SEA : GRASS))
  const map: MapData = { ...plain, tilesets: [{ ...tileset, collision: { 1: 'never' } }], layers: [{ ...landOf(plain), area, layers: [wall] }] }
  const from = { x: -30 * 16 + 8, y: 8 }
  const to = { x: 30 * 16 + 8, y: 8 }
  const space = mapSpace(map, 'land')
  const walk = findPath(walkingNav(space, catalog).grid, from, to)
  assert.ok(walk, 'there is a way round')
  assert.deepEqual(walk.at(-1), to)
  assert.ok(walk.some((p) => Math.floor(p.y / 16) <= -97), 'up through the gap')
  const grown = growTo(space, { column: -90, row: 60, columns: 1, rows: 1 })
  const low = findPath(walkingNav(grown, catalog).grid, from, to)
  assert.ok(low?.some((p) => p.y > 4 * 16), 'ground added below is a nearer way round')
  const right = findPath(walkingNav(growTo(space, { column: 90, row: 0, columns: 1, rows: 1 }), catalog).grid, from, to)
  assert.deepEqual(right, walk, 'ground added elsewhere changes nothing')
  // The same grid, told the map grew and was then cut back, walks as one made anew each time.
  const nav = walkingNav(space, catalog)
  const { grid } = nav
  nav.update(grown, {})
  assert.equal(nav.grid, grid, 'a walk under way keeps its grid')
  assert.deepEqual(findPath(nav.grid, from, to), low)
  nav.update(space, {})
  assert.deepEqual(findPath(nav.grid, from, to), walk)
  assert.equal(nav.grid.open(0, 60), false, 'what was cut off is no longer walked on')
})

test('brushes, rectangles and blended paint reach tiles left of and above 0,0, and stay in the area', async () => {
  const { applyWangPaint, lineBrushTiles, rectTiles } = await import('../src/renderer/src/components/maps/wangAutoTile')
  const { pictureBlendTable } = await import('../src/shared/tilesetBlend')
  const { bundledAtlas } = await import('../src/engine/maps/bundledAtlas')
  const { BUNDLED_SHEET } = await import('./support/bakedMap')
  assert.deepEqual(rectTiles(-42, -21, -39, -19, AREA).map(tileOf), [[-40, -20], [-39, -20], [-40, -19], [-39, -19]])
  const line = lineBrushTiles(-3, 0, 3, 0, 1, AREA).map(tileOf)
  assert.deepEqual(line.map(([column]) => column).sort((a, b) => a - b), [-3, -2, -1, 0, 1, 2, 3], 'one stroke crosses 0')

  // The same paint, chunks apart, gives the same tiles: blending counts from nowhere.
  const table = pictureBlendTable(bundledAtlas(BUNDLED_SHEET))
  const [under, over] = Object.values(table.solid).filter((tiles) => tiles.length).map((tiles) => tiles[0] + 1)
  const painted = (shift: number) => {
    const area = { column: shift, row: shift, columns: 20, rows: 20 }
    const layer = groundLayer(area, () => under)
    const next = applyWangPaint({ layer, area, firstGid: 1, tiles: [tileNumber(shift + 9, shift + 9), tileNumber(shift + 10, shift + 9)], paintGid: over, table })
    return Array.from({ length: 400 }, (_, i) => tileAt(next, shift + (i % 20), shift + Math.floor(i / 20)))
  }
  const here = painted(0)
  assert.ok(new Set(here).size > 2, 'the paint blends into what is round it')
  assert.deepEqual(painted(-10), here)
  assert.deepEqual(painted(-64), here)
})

/** `map` with `tiles` (each a column and row) painted with `gid` on its ground, as Map Studio's Paint does. */
function paintedOn(map: MapData, tiles: [number, number][], gid: number): MapData {
  const numbers = tiles.map(([column, row]) => tileNumber(column, row))
  return withTilesEdited(map, 'ground', numbers, (layer) => applyWangPaint({ layer, area: gid ? areaHolding(AREA, numbers) : AREA, firstGid: 1, tiles: numbers, paintGid: gid, table: null }))
}

const box = (column: number, row: number, columns: number, rows: number): [number, number][] =>
  Array.from({ length: columns * rows }, (_, i) => [column + (i % columns), row + Math.floor(i / columns)])

test('painting past the edge grows the map to exactly the tiles painted, and erasing never grows it', () => {
  const map = shore()
  const painted = paintedOn(map, [[-45, -20], [-44, -20], [3, 25]], GRASS)
  assert.deepEqual(landOf(painted).area, { column: -45, row: -20, columns: 85, rows: 46 })
  assert.equal(tileAt(groundOf(painted), -45, -20), GRASS)
  assert.equal(tileAt(groundOf(painted), 3, 24), 0, 'the ground between stays empty')
  assert.deepEqual(landOf(paintedOn(map, [[0, 0]], GRASS)).area, AREA, 'paint inside leaves its size')
  assert.deepEqual(landOf(paintedOn(map, [[-45, -20], [-40, -20]], 0)).area, AREA)
})

test('collision painted past the edge grows the map to hold it, and erasing it never does', () => {
  const land = landOf(shore())
  const all = () => true
  const painted = withCollisionPainted(land, [tileNumber(-45, 0), tileNumber(2, 25)], 'never', all)
  assert.deepEqual(painted.area, { column: -45, row: -20, columns: 85, rows: 46 })
  const at = (layer: MapLayerData, column: number, row: number) => layer.collision.types[(layer.collision.chunks[chunkKeyAt(column, row)]?.[chunkSlot(column, row)] ?? 0) - 1] ?? ''
  assert.equal(at(painted, -45, 0), 'never')
  assert.equal(at(painted, 2, 25), 'never')
  assert.equal(at(painted, 3, 25), '')
  assert.equal(painted.layers, land.layers, 'its tiles are untouched')
  assert.equal(withCollisionPainted(land, [tileNumber(-45, 0)], '', all), land, 'nothing to erase out there')
  const erased = withCollisionPainted(painted, [tileNumber(-45, 0), tileNumber(-60, 0)], '', all)
  assert.equal(at(erased, -45, 0), '')
  assert.deepEqual(erased.area, painted.area)
})

test('one blended tile painted on empty ground changes that tile alone', async () => {
  const { pictureBlendTable } = await import('../src/shared/tilesetBlend')
  const { bundledAtlas } = await import('../src/engine/maps/bundledAtlas')
  const { BUNDLED_SHEET } = await import('./support/bakedMap')
  const table = pictureBlendTable(bundledAtlas(BUNDLED_SHEET))
  const gid = Object.values(table.solid).filter((tiles) => tiles.length)[0][0] + 1
  const tile = tileNumber(-60, 7)
  const map = withTilesEdited(shore(), 'ground', [tile], (layer) => applyWangPaint({ layer, area: areaHolding(AREA, [tile]), firstGid: 1, tiles: [tile], paintGid: gid, table }))
  let added = 0
  eachTile(groundOf(map), (column, row) => void (areaHolds(AREA, column, row) || added++))
  assert.equal(added, 1)
  assert.deepEqual(landOf(map).area, { column: -60, row: -20, columns: 100, rows: 40 })
})

test('things put or moved past the edge grow the map; those left where they were never do', () => {
  const plain = shore()
  const spawner = (id: string, x: number, y: number): CreatureSpawner => ({ id, name: id, monsterId: 'wolf', at: { x, y }, disposition: 'hostile', spawnWhen: 'map_load', resetWhen: 'never' })
  const withSpawners = (map: MapData, spawners: CreatureSpawner[]): MapData => ({ ...map, layers: [{ ...landOf(map), spawners }] })
  const inside = grownToHold(plain, withSpawners(plain, [spawner('a', 0, 0)]))
  assert.deepEqual(landOf(inside).area, AREA)
  const out = grownToHold(inside, withSpawners(inside, [spawner('a', 0, 0), spawner('b', -50 * 16 + 3, 0)]))
  assert.deepEqual(landOf(out).area, { column: -50, row: -20, columns: 90, rows: 40 })

  // Trimmed past it, it stays trimmed while the thing stays put, whatever else changes.
  const trimmed: MapData = { ...out, layers: [{ ...landOf(out), area: AREA }] }
  const renamed = withSpawners(trimmed, landOf(trimmed).spawners!.map((s) => ({ ...s, name: 'Den' })))
  assert.deepEqual(landOf(grownToHold(trimmed, renamed)).area, AREA)
  const moved = withSpawners(trimmed, landOf(trimmed).spawners!.map((s) => (s.id === 'a' ? { ...s, at: { x: 0, y: 30 * 16 } } : s)))
  assert.deepEqual(landOf(grownToHold(trimmed, moved)).area, { column: -40, row: -20, columns: 80, rows: 51 })

  const picture = { ...base, id: 'pic', name: 'Pic', kind: 'image' as const, image: 'p.png', size: { w: 32, h: 32 }, scale: 1, rotation: 0, offset: { x: 39 * 16 + 1, y: 0 } }
  const pictured = grownToHold(plain, { ...plain, layers: [{ ...landOf(plain), layers: [...landOf(plain).layers, picture] }] })
  assert.deepEqual(landOf(pictured).area, { column: -40, row: -20, columns: 82, rows: 40 }, 'all of a picture is held')

  const zone: SpaceLists['triggers'] = { id: 't', name: 'Zone', shape: { kind: 'box', x: 0, y: -30 * 16, w: 32, h: 32 }, fires: 'enter', once: false, conditions: [], targets: [] }
  assert.equal(landOf(grownToHold(plain, { ...plain, layers: [{ ...landOf(plain), triggers: [zone] }] })).area.row, -30)
})

test("a character stood past the edge grows the world's map", () => {
  const use: WorldMapUse = { map: 'm', template: 'm', instance: shore(),stand: {} }
  const stood = worldMapGrown(use, { ...use, stand: { hero: { layer: 'land', at: { x: 0, y: 40 * 16 } } } })
  assert.deepEqual(landOf(stood.instance).area, { column: -40, row: -20, columns: 80, rows: 61 })
  assert.equal(worldMapGrown(stood, { ...stood, layerOf: { 'prop:a': 'g1' } }).instance, stood.instance)
})

test('Make cells makes only what is missing: every other cell keeps its id and place, and the new ones fit round them', () => {
  const plain = shore()
  const cells = generateSubdivision(mapSpace(plain, 'land'), source)
  const map: MapData = { ...plain, layers: [{ ...landOf(plain), cells }] }
  assert.equal(makeMissingCells(mapSpace(map, 'land'), source), null, 'nothing is missing')
  assert.deepEqual(missingCellAreas(mapSpace(map, 'land'), source), [])

  // A little past the edge, in a chunk that has cells, and far off, in one that has none.
  const grown = paintedOn(map, [...box(-50, -10, 10, 8), ...box(C + 6, 0, 6, 6)], GRASS)
  const space = mapSpace(grown, 'land')
  assert.equal(missingCellAreas(space, source).length, 2)
  const edit = makeMissingCells(space, source)!
  const before = MapCells.of(space)
  assert.ok(edit.removed.length && edit.removed.every((id) => before.find(id)?.domain === ''), 'only cells of no terrain go')
  const after = MapCells.of(mapSpace(withCellEdit(grown, edit), 'land'))
  for (const cell of before.all()) {
    if (cell.domain === '') continue
    const now = after.find(cell.id)
    assert.ok(now, 'every cell of the land is still there')
    assert.ok(Math.abs(before.areaOf(cell.id) - after.areaOf(cell.id)) < 1e-3,'and the size it was')
  }
  for (const [column, row] of [[-50, -10], [-41, -3], [C + 6, 0], [C + 11, 5]]) assert.equal(after.at({ x: column * 16 + 8, y: row * 16 + 8 })?.domain, 'land')
  assert.equal(after.at({ x: -55 * 16, y: -5 * 16 })?.domain, '', 'empty ground beside it has a cell of no terrain')
  assertFilled(edit.cells.land)
  assert.equal(makeMissingCells(mapSpace(withCellEdit(grown, edit), 'land'), source), null, 'once made, nothing is missing')

  const sizes = cellSizes(mapSpace(plain, 'land'))
  assert.deepEqual(sizesOfCells(cells), sizes)
  assert.equal(edit.cells.land.parameters.spacing, sizes.fine, 'the new cells are the size of the old')
})

test('Make cells fits round a border that was moved by hand', () => {
  const plain = shore()
  const map: MapData = { ...plain, layers: [{ ...landOf(plain), cells: generateSubdivision(mapSpace(plain, 'land'), source) }] }
  const own = MapCells.of(mapSpace(map, 'land'))
  const edge = -40 * 16
  // A corner on the old edge that isn't on a chunk line, pulled a little way out.
  const corner = own.all().flatMap((c) => (c.domain === 'land' ? c.outline : [])).find((p) => p.x === edge && p.y > -10 * 16 && p.y < -2 * 16)!
  const moved = withCellEdit(map, moveMapBorder(mapSpace(map, 'land'), corner, { x: corner.x - 5, y: corner.y }))
  const grown = paintedOn(moved, box(-50, -12, 10, 12), GRASS)
  const edit = makeMissingCells(mapSpace(grown, 'land'), source)!
  assertFilled(edit.cells.land)
})

test('a trim says what goes, keeps cells and whole things, and is undone exactly with what changed since kept', () => {
  const plain = shore(LONG)
  const cells = generateSubdivision(mapSpace(plain, 'land'), source)
  const den = (id: string, x: number): CreatureSpawner => ({ id, name: id, monsterId: 'wolf', at: { x, y: 0 }, disposition: 'hostile', spawnWhen: 'map_load', resetWhen: 'never' })
  const land: MapLayerData = { ...landOf(plain), cells, spawners: [den('Near', 0), den('Far', -39 * 16)], collision: { types: ['never'], chunks: { '-2,0': Array.from({ length: C * C }, () => 1) } } }
  const map: MapData = { ...plain, layers: [land] }
  const space = mapSpace(map, 'land')
  const area: TileArea = { ...LONG, column: -4, columns: C + 12 }
  const door = { name: 'Inn · Front', at: { x: -20 * 16, y: 0 } }
  const plan = trimPlan(space, area, [door, { name: 'Kept', at: { x: 0, y: 0 } }], [{ name: 'Mira', at: { x: -30 * 16, y: 0 } }])
  assert.equal(plan.tiles, (C + 4) * 40)
  assert.deepEqual(plan.outside.map((o) => o.name), ['Far', 'Mira'])
  assert.deepEqual(plan.blocked, [door])
  assert.ok(plan.cells.length)
  assert.deepEqual(trimPlan(mapSpace(trimmedTo(map, 'land', area), 'land'), { ...area, columns: 40 }, [door], []).blocked, [], 'a door off the map before the trim is not in its way')

  const cut = trimmedTo(map, 'land', area)
  assert.deepEqual(landOf(cut).area, area)
  assert.equal(landOf(cut).spawners, land.spawners, 'things past the edge are kept')
  const left = new Set(MapCells.of(mapSpace(cut, 'land')).all().map((c) => c.id))
  assert.deepEqual(MapCells.of(space).all().map((c) => c.id).filter((id) => !left.has(id)).sort(), [...plan.cells].sort())

  const region = Object.fromEntries(MapCells.of(space).all().map((c) => [c.id, 'shire']))
  const use: WorldMapUse = { map: 'm', template: 'm', instance: map, stand: {}, cellRegions: region }
  const step = trimStep(use, 'land', area)
  const done = step.done(use)
  assert.ok(plan.cells.every((id) => !done.cellRegions![id]))
  // A prop put down after the trim is still there when the trim is undone.
  const later: WorldMapUse = { ...done, instance: { ...done.instance, layers: [{ ...landOf(done.instance), spawners: [...land.spawners!, den('New', 16)] }] } }
  const back = step.undone(later)
  assert.deepEqual(landOf(back.instance).area, LONG)
  assert.deepEqual(groundOf(back.instance).chunks, groundOf(map).chunks)
  assert.deepEqual(landOf(back.instance).collision, land.collision)
  assert.deepEqual(landOf(back.instance).cells, cells)
  assert.deepEqual(back.cellRegions, region)
  assert.deepEqual(landOf(back.instance).spawners!.map((s) => s.name), ['Near', 'Far', 'New'])
})

test("what's there is its tiles, paint, things and marks; an empty map has nothing", () => {
  const empty: MapData = { ...shore(), layers: [completeMapLayer('Land', 64, 64)] }
  const id = landOf(empty).id
  assert.equal(contentArea(mapSpace(empty, id), []), null)
  const painted = withTilesEdited(empty, groundOf(empty).id, [tileNumber(5, 6)], (layer) => {
    const writer = new TileWriter(layer, landOf(empty).area)
    writer.set(5, 6, GRASS)
    return writer.done(layer)
  })
  assert.deepEqual(contentArea(mapSpace(painted, id), []), { column: 5, row: 6, columns: 1, rows: 1 })
  assert.deepEqual(contentArea(mapSpace(painted, id), [{ name: 'Door', at: { x: 160, y: 0 } }]), { column: 5, row: 0, columns: 6, rows: 7 })
})

test('a map held a chunk at a time is trimmed holding only what the trim cuts, and grows back when undone', async () => {
  const { maps } = await import('../src/engine/maps/store')
  const { writtenVersions } = await import('../src/engine/maps/chunkFiles')
  const { HeldMap } = await import('../src/shared/mapLayers')
  const { wholeOf } = await import('./support/storedMaps')
  const wide: TileArea = { column: -2 * C, row: -2 * C, columns: 5 * C, rows: 5 * C }
  const plain = shore()
  const map = maps.create('Wide', { tile: plain.tile, tilesets: [], layers: [{ ...landOf(plain), area: wide, layers: [groundLayer(wide, () => GRASS)] }] })
  const whole = wholeOf(maps.read(map.id)!)
  const land = landOf(whole).id
  const outline = maps.outline(map.id)!
  let reads = 0
  const held = new HeldMap(outline.map, outline.layers, async (want) => {
    reads += Object.values(want).flat().length
    return maps.chunks(map.id, want)
  })
  assert.equal(new Set(held.edgeReach(land).map((a) => `${a.column},${a.row}`)).size, 16,'where the tiles end is found from the outermost of 25 chunks')

  const area: TileArea = { ...wide, column: wide.column + 4, columns: wide.columns - 4 }
  await held.pin('trim', held.trimReach(land, area))
  assert.equal(reads, 5, 'one side cut loads only that side')
  const before = held.joined(outline.map)
  const cut = held.edit(before, trimmedTo(before, land, area))
  const edit = held.takeEdit(cut)
  assert.equal(Object.values(edit.parts).flatMap((parts) => Object.keys(parts)).length, 5)
  maps.saveParts(edit)
  held.saved(edit, writtenVersions(maps.chunkDir(map.id), edit.parts))
  // The store telling of that very save finds nothing changed.
  const told: number[] = []
  const stop = held.listenRefresh((areas) => told.push(areas.length))
  const after = maps.outline(map.id)!
  held.refresh(after.map, after.layers)
  stop()
  assert.deepEqual(told, [0], 'its own save reads nothing again')
  const stored = wholeOf(maps.read(map.id)!)
  assert.deepEqual(landOf(stored).area, area)
  assert.equal(tileAt(groundOf(stored), area.column - 1, 0), 0)
  assert.equal(tileAt(groundOf(stored), area.column, 0), GRASS)

  const now = held.joined(cut)
  maps.saveParts(held.takeEdit(held.edit(now, untrimmed(now, landOf(before), landOf(trimmedTo(before, land, area))))))
  const back = wholeOf(maps.read(map.id)!)
  assert.deepEqual(landOf(back).area, wide)
  assert.deepEqual(groundOf(back).chunks, groundOf(whole).chunks)
  maps.remove(map.id)
})

test("a world's doors are marked where they are entered, come back out and arrive", () => {
  const plain = shore()
  const prop = objectLayerFrom({ id: 'inn', name: 'Inn', kind: 'Props', states: [{ image: 'inn.png' }], size: { w: 32, h: 32 } } as never, { x: 64, y: 64 })
  const instance: MapData = { ...plain, layers: [{ ...landOf(plain), layers: [...landOf(plain).layers, prop] }] }
  const door = { id: 'd', label: 'Front', approach: { type: 'interaction_point', action: 'd', x: 0, y: 40 } as never, destination: 'cellar', destinationLayer: 'floor', arrival: { x: 8, y: 9 }, returnOffset: { x: 0, y: 48 } }
  const use: WorldMapUse = { map: 'm', template: 'm', instance, stand: {}, entrances: { inn: { object: prop.id, collision: '', doors: [door] } } }
  const name = 'Inn · Front'
  assert.deepEqual(doorMarks([use], 'm', 'land', () => 'Inn'), [{ name, at: { x: 80, y: 120 } }, { name, at: { x: 80, y: 128 } }])
  assert.deepEqual(doorMarks([use], 'cellar', 'floor', () => 'Inn'), [{ name, at: { x: 8, y: 9 } }])
  assert.deepEqual(doorMarks([use], 'cellar', 'other', () => 'Inn'), [])
})

/** Every chunk with cells is covered by them exactly once. */
function assertFilled(cells: MapSubdivision): void {
  const grid = CellGrid.from(cells)
  const { chunkWidth, chunkHeight } = cells.parameters
  for (const key of grid.chunks()) {
    const sum = grid.inChunk(key).reduce((n, cell) => n + grid.areaOf(cell.id), 0)
    assert.ok(Math.abs(sum - chunkWidth * chunkHeight) < 1, `chunk ${key} is covered once (${sum} of ${chunkWidth * chunkHeight})`)
  }
}

test('ground painted outside the made map leaves it as it was, with nothing to report', async () => {
  const { blankMap } = await import('../src/shared/graphTypes')
  const { storeMade } = await import('../src/shared/mapGen/storedMap')
  const { paintMade } = await import('../src/shared/mapGen/paintMade')
  await import('../src/shared/mapGen')
  const plain = shore()
  const made = storeMade({ map: blankMap(40, 20, 1), anchors: null, terrains: {}, goBetween: true, name: 'Land' })
  const map: MapData = { ...plain, layers: [{ ...landOf(plain), made }] }
  const { map: after, issues } = paintMade(map, 'ground', [tileNumber(-3, -3), tileNumber(-40, 2)], () => atlas)
  assert.deepEqual(issues, [])
  assert.deepEqual(landOf(after).made, made)
})

test('overviews cover both sides of 0,0, and growing past a level adds one above it', () => {
  assert.equal(overviewLevels(areaFrom0(C, C)), 1)
  assert.equal(overviewLevels({ column: -C, row: -C, columns: 2 * C, rows: 2 * C }), 1, 'four pictures round 0,0, never one')
  assert.equal(overviewLevels({ column: -C - 1, row: 0, columns: 2 * C + 1, rows: C }), 2, 'one tile further left takes a level more')
  assert.deepEqual(overviewKeysOver(LONG, 0), ['-2,-1', '-1,-1', '0,-1', '1,-1', '-2,0', '-1,0', '0,0', '1,0'])
  assert.deepEqual(overviewKeysOver(LONG, 1), ['-1,-1', '0,-1', '-1,0', '0,0'])
  assert.equal(overviewKeyOf('-3,-1', 1), '-2,-1')
  assert.ok(overviewChildren('-2,-1').includes('-3,-1'))
  assert.deepEqual(overviewPlace('-1,-1', 1), { column: -2 * C, row: -2 * C, span: 2 * C })
})

test('a stored map keeps, reads by chunk and shows from afar what is left of and above 0,0, and grows on disk writing no chunk', async () => {
  const { maps } = await import('../src/engine/maps/store')
  const { HeldMap } = await import('../src/shared/mapLayers')
  const { wholeOf } = await import('./support/storedMaps')
  const plain = shore()
  const map = maps.create('Shore', { tile: plain.tile, tilesets: [], layers: plain.layers })
  const read = wholeOf(maps.read(map.id)!)
  const land = landOf(read)
  assert.deepEqual(land.area, AREA)
  assert.deepEqual(groundOf(read).chunks, groundOf(plain).chunks)

  const outline = maps.outline(map.id)!
  const held = new HeldMap(outline.map, outline.layers, async (want) => maps.chunks(map.id, want))
  await held.pin('view', [{ space: land.id, column: -40, row: -20, columns: 4, rows: 4 }])
  const seen = held.joined(outline.map)
  assert.deepEqual(Object.keys(groundOf(seen).chunks), ['-1,-1'], 'only the chunk looked at is loaded')

  const folder = path.join(maps.chunkDir(map.id), groundOf(read).id)
  const files = fs.readdirSync(folder).sort()
  const times = () => files.map((file) => fs.statSync(path.join(folder, file)).mtimeMs)
  const before = times()
  const grown = held.edit(seen, { ...seen, layers: growTo(mapSpace(seen, land.id), { column: -200, row: -200, columns: 1, rows: 1 }).layers })
  const edit = held.takeEdit(grown)
  assert.deepEqual(Object.values(edit.parts).flatMap((parts) => Object.keys(parts)), [], 'growing writes no chunk')
  maps.saveParts(edit)
  const after = wholeOf(maps.read(map.id)!)
  assert.deepEqual(landOf(after).area, { column: -200, row: -200, columns: 240, rows: 220 })
  assert.deepEqual(groundOf(after).chunks, groundOf(plain).chunks)
  assert.deepEqual(fs.readdirSync(folder).sort(), files)
  assert.deepEqual(times(), before)
  const top = overviewLevels(landOf(after).area) - 1
  assert.ok(top > overviewLevels(AREA) - 1, 'it has levels it had not')
  assert.deepEqual(Object.keys(maps.overview(map.id, land.id, top, overviewKeysOver(landOf(after).area, top))).sort(), ['-1,-1', '-1,0', '0,-1', '0,0'], 'and they can be read')
  maps.remove(map.id)
})
