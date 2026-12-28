import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { GameDef } from '../src/shared/game/defs'
import type { LayerReader } from '../src/shared/mapLayers'
import type { MapLayerData, MapSpace, TileLayerData, Tileset } from '../src/shared/maps'
import { chunkKeyAt, chunkNumberAt, chunkOf } from '../src/shared/mapLayers/chunk'
import { chunkedTiles } from '../src/shared/mapLayers/tileGrid'
import './support/viteGlob'

const { catalogData, catalogFrom, defTypes, starterDefs } = await import('../src/shared/game/defs')
const { findPath, navSummary, walkingNav } = await import('../src/shared/game/nav')
const { COLLISION_CHUNK, wholeLayers } = await import('../src/shared/mapLayers')
const { ANY_ZOOM } = await import('../src/shared/maps')
const { mapSpace } = await import('../src/shared/mapLayers/completeMap')

const defs: Record<string, GameDef[]> = Object.fromEntries(defTypes().map((t) => [t.type, starterDefs(t)]))
const cat = catalogFrom(catalogData(defs))

const COLUMNS = 5 * COLLISION_CHUNK
const ROWS = 3 * COLLISION_CHUNK
/** The wall's column, the row it is open at, and the column walked to. */
const AT = 2.5 * COLLISION_CHUNK
const GAP = ROWS - 6
const FAR = COLUMNS - 10
const OPEN = 1
const WALL = 2
const tileset: Tileset = { id: 'ts', name: 'Ground', image: 'g.png', first: 1, tile: { w: 16, h: 16 }, columns: 2, count: 2, margin: 0, spacing: 0, collision: { 1: 'never' } }
const base = { visible: true, opacity: 1, offset: { x: 0, y: 0 }, zoom: ANY_ZOOM }

/** Open ground with a wall down column `AT`, open only at `gap` rows. */
function walled(gap: number[]): MapSpace {
  const tiles = Array.from({ length: COLUMNS * ROWS }, (_, i) => (i % COLUMNS === AT &&!gap.includes(Math.floor(i / COLUMNS)) ? WALL : OPEN))
  const ground: TileLayerData = { ...base, id: 'ground', name: 'Ground', kind: 'tiles', chunks: chunkedTiles(COLUMNS, ROWS, tiles) }
  const layer: MapLayerData = { ...base, id: 'map', name: 'Map', kind: 'map', area: { column: 0, row: 0, columns: COLUMNS, rows: ROWS }, layers: [ground], collision: { types: [], chunks: {} } }
  return mapSpace({ id: 'm', name: 'M', tile: { w: 16, h: 16 }, tilesets: [tileset], layers: [layer], updatedAt: 0 }, layer.id)
}

/** Reads tiles only from the chunks let in, as a map held in chunks does; a chunk a layer keeps nothing in reads without holding it. */
function heldReader(): { reader: LayerReader; allow: (chunks: number[]) => void } {
  const allowed = new Set<number>()
  const keptOf = new WeakMap<object, Set<string>>()
  const kept = (layer: Parameters<LayerReader['kept']>[0]) => {
    const known = keptOf.get(layer)
    if (known) return known
    const made = new Set(wholeLayers.kept(layer))
    keptOf.set(layer, made)
    return made
  }
  const check = (layer: Parameters<LayerReader['kept']>[0], column: number, row: number) => {
    const key = chunkKeyAt(column, row)
    if (!kept(layer).has(key)) return
    if (!allowed.has(chunkNumberAt(column, row))) throw new Error(`read a tile of chunk ${key}, which isn't held`)
  }
  return {
    allow: (chunks) => chunks.forEach((c) => allowed.add(c)),
    reader: {
      tile: (layer, column, row) => (check(layer, column, row), wholeLayers.tile(layer, column, row)),
      painted: (layer, column, row) => (check(layer, column, row), wholeLayers.painted(layer, column, row)),
      kept: (layer) => wholeLayers.kept(layer)
    }
  }
}

const from = { x: 8, y: 8 }
const to = { x: FAR * 16 + 8, y: 8 }

test('a map held in chunks routes through chunks it never held, and finds its tiles holding only the chunks along the way', () => {
  const map = walled([GAP])
  const whole = findPath(walkingNav(map, cat).grid, from, to)
  assert.ok(whole, 'the whole map has a way round the wall')
  const { reader, allow } = heldReader()
  const nav = walkingNav(map, cat, {}, undefined, { reader, summary: navSummary(map, cat) })
  const ends = [nav.grid.chunkAt(0, 0), nav.grid.chunkAt(FAR, 0)]
  allow(ends)
  nav.hold(ends)
  const chunks = nav.routeChunks(from, to)
  assert.ok(chunks, 'the summary routes round the wall')
  allow(chunks)
  nav.hold(chunks)
  const held = findPath(nav.grid, from, to)
  assert.ok(held, 'the tiles along the route are enough to walk it')
  assert.deepEqual(held.at(-1), to)
  assert.ok(held.some((p) => p.y > (GAP - 10) * 16), 'it goes through the gap')
  assert.ok(nav.grid.heldChunks().length < (COLUMNS / COLLISION_CHUNK) * (ROWS / COLLISION_CHUNK), 'not every chunk was held')
  nav.drop(chunks.filter((c) => !ends.includes(c)))
  assert.ok(nav.routeChunks(from, to), 'dropping chunks keeps the routes')
})

test('a change to a chunk held in chunks asks for what it needs, then routes as the whole map does', () => {
  const { reader, allow } = heldReader()
  const nav = walkingNav(walled([GAP]), cat, {}, undefined, { reader, summary: navSummary(walled([GAP]), cat) })
  const ends = [nav.grid.chunkAt(0, 0), nav.grid.chunkAt(FAR, 0)]
  allow(ends)
  nav.hold(ends)
  nav.repaint(walled([]), {}, { column: AT, row: GAP, columns: 1, rows: 1 })
  const missing = nav.missing()
  assert.ok(missing.length > 0, 'the changed chunk and its neighbours must be read')
  allow(missing)
  nav.hold(missing)
  assert.deepEqual(nav.missing(), [])
  assert.equal(nav.routeChunks(from, to), null, 'the wall has no gap now')
  assert.equal(findPath(walkingNav(walled([]), cat).grid, from, to), null)
})

/** A map 1024 chunks across and down with tiles only in chunk `2,0`: a wall down column `AT` of its rows. */
function sparse(): MapSpace {
  const size = COLLISION_CHUNK * 1024
  const wall = Array.from({ length: COLLISION_CHUNK * COLLISION_CHUNK }, (_, i) => (i % COLLISION_CHUNK === AT - 2 * COLLISION_CHUNK ? WALL : 0))
  const ground: TileLayerData = { ...base, id: 'ground', name: 'Ground', kind: 'tiles', chunks: { '2,0': wall } }
  const layer: MapLayerData = { ...base, id: 'map', name: 'Map', kind: 'map', area: { column: 0, row: 0, columns: size, rows: size }, layers: [ground], collision: { types: [], chunks: {} } }
  return mapSpace({ id: 'm', name: 'M', tile: { w: 16, h: 16 }, tilesets: [tileset], layers: [layer], updatedAt: 0 }, layer.id)
}

test('a huge map reads only the chunks it keeps, and routes round them through ground it never reads', () => {
  const map = sparse()
  const { reader, allow } = heldReader()
  const nav = walkingNav(map, cat, {}, undefined, { reader })
  const kept = nav.grid.chunkAt(AT, 0)
  assert.deepEqual(nav.missing(), [kept], 'only the chunk with tiles must be read')
  allow([kept])
  nav.hold([kept])
  assert.ok(nav.ready)
  assert.deepEqual(Object.keys(nav.summary().chunks), ['2,0'], 'the summary holds only the kept chunk')
  const chunks = nav.routeChunks(from, to)
  assert.ok(chunks, 'the route goes round the wall below it')
  assert.ok(chunks.some((c) => chunkOf(c)[1] > 0), 'through the row of chunks below')
  nav.hold(chunks)
  const path = findPath(nav.grid, from, to)
  assert.ok(path, 'the tiles along the route are enough to walk it')
  assert.deepEqual(path.at(-1), to)
  assert.ok(nav.grid.heldChunks().length < 64, 'only chunks near the route were worked out')
})
