import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { TileLayerData } from '../src/shared/maps'

const { ANY_ZOOM } = await import('../src/shared/maps')
const { keptIn } = await import('../src/shared/mapLayers/tilesKept')
const { TileWriter, chunkedTiles, checkTileChunk, eachTile, tileAt, trimmedChunks } = await import('../src/shared/mapLayers/tileGrid')
const { areaFrom0 } = await import('../src/shared/mapLayers/area')
const { COLLISION_CHUNK: C, chunkKeyAt } = await import('../src/shared/mapLayers/chunk')
const { tileGridChunks } = await import('../src/shared/mapLayers/storedChunks')

/** A column (and row) a little way into the second chunk. */
const E = C + 8
/** The chunk holding the last tile of a million by a million. */
const LAST = chunkKeyAt(999_999, 999_999)

const layer = (chunks: TileLayerData['chunks'] = {}): TileLayerData => ({
  id: 'g',
  kind: 'tiles',
  name: 'Ground',
  visible: true,
  opacity: 1,
  offset: { x: 0, y: 0 },
  zoom: ANY_ZOOM,
  chunks
})

test('a tile layer holds only the chunks with tiles, however big it is', () => {
  const huge = layer()
  const writer = new TileWriter(huge, areaFrom0(1_000_000, 1_000_000))
  writer.set(999_999, 999_999, 5)
  writer.set(3, 4, 7)
  const done = writer.done(huge)
  assert.deepEqual(Object.keys(done.chunks).sort(), ['0,0', LAST])
  assert.ok(Object.values(done.chunks).every((part) => part.length === C * C), 'every chunk is a whole chunk')
  assert.equal(tileAt(done, 999_999, 999_999), 5)
  assert.equal(tileAt(done, 3, 4), 7)
  assert.equal(tileAt(done, 500_000, 500_000), 0, 'a chunk not kept is empty')
  assert.equal(tileAt(done, -1, 0), 0, 'outside the layer is empty')
})

test('a writer copies only the chunks it writes, and drops one left empty', () => {
  const start = new TileWriter(layer(), areaFrom0(2 * C, 2 * C))
  start.set(1, 1, 3)
  start.set(E, E, 4)
  assert.equal(start.set(2 * C, 1, 3), false, 'a tile past the area is left')
  const base = start.done(layer())
  const writer = new TileWriter(base, areaFrom0(2 * C, 2 * C))
  assert.equal(writer.set(1, 1, 3), false, 'writing what is there changes nothing')
  assert.equal(writer.done(base), base, 'nothing written: the same layer')
  writer.set(E, E, 0)
  writer.set(2, 2, 9)
  const next = writer.done(base)
  assert.deepEqual(Object.keys(next.chunks), ['0,0'], 'the emptied chunk goes')
  assert.notEqual(next.chunks['0,0'], base.chunks['0,0'], 'the written chunk is a new one')
  assert.deepEqual(base.chunks['0,0'][2 * C + 2], 0, 'the layer written from is never changed')
  assert.deepEqual(writer.written().sort(), ['0,0', '1,1'])
})

test('a row-by-row list is cut into whole chunks, and read back tile for tile', () => {
  const list = Array.from({ length: E * (C + 3) }, (_, i) => (i % 3 === 0 ? i : 0))
  const grid = layer(chunkedTiles(E, C + 3, list))
  assert.equal(grid.chunks['1,0'].length, C * C, 'a chunk at the edge is whole too')
  assert.equal(grid.chunks['1,1'].length, C * C)
  assert.equal(tileAt(grid, E, 0), 0, 'with nothing past the edge')
  for (let i = 0; i < list.length; i++) assert.equal(tileAt(grid, i % E, Math.floor(i / E)), list[i])
  let seen = 0
  eachTile(grid, (c, r, gid) => {
    assert.equal(gid, list[r * E + c])
    seen++
  })
  assert.equal(seen, list.filter(Boolean).length, 'every tile with a gid is visited once')
  let inArea = 0
  eachTile(grid, () => inArea++, { column: 0, row: 0, columns: 4, rows: 1 })
  assert.equal(inArea, 1, 'only the area asked for is visited')
})

test('trimming keeps the chunks wholly inside as they are, and empties what is past the edge in the others', () => {
  const writer = new TileWriter(layer(), areaFrom0(2 * C, 2 * C))
  writer.set(1, 1, 2)
  writer.set(C + 18, C + 18, 3)
  writer.set(E, 10, 4)
  writer.set(C + 23, 10, 5)
  const base = writer.done(layer())
  const chunks = trimmedChunks(base.chunks, keptIn(areaFrom0(C + 16, C + 16)))
  assert.equal(chunks['0,0'], base.chunks['0,0'], 'a chunk wholly inside is the same object')
  assert.equal(chunks['1,0'].length, C * C, 'a chunk at the new edge stays whole')
  assert.equal(chunks['1,0'][10 * C + 8], 4)
  assert.equal(chunks['1,0'][10 * C + 23], 0, 'a tile past the edge goes')
  assert.equal(chunks['1,1'], undefined, 'a chunk left with no tile goes')
})

test('a stored tile layer splits and joins by chunk, and refuses a chunk that does not fit', () => {
  const writer = new TileWriter(layer(), areaFrom0(E, E))
  writer.set(C + 3, C + 3, 6)
  const full = writer.done(layer())
  const { kept, chunks } = tileGridChunks.split(full as unknown as Record<string, unknown>)
  assert.equal(kept.chunks, undefined, 'the outline keeps no tiles')
  assert.equal(chunks['1,1'], full.chunks['1,1'], 'a chunk is moved, not copied')
  const joined = tileGridChunks.join(kept, chunks) as unknown as TileLayerData
  assert.equal(tileAt(joined, C + 3, C + 3), 6)
  assert.throws(() => tileGridChunks.check(kept, { '1,1': [1, 2, 3] }), /not a whole chunk/)
  assert.throws(() => checkTileChunk('0,0', new Array(C * C).fill(-1)), /not a tile/)
  assert.throws(() => tileGridChunks.check(kept, { '-0,0': new Array(C * C).fill(1) }), /not a map chunk/, 'a key that is not a chunk\'s is refused')
})

test('a tile layer kept with all its tiles in it, as before, is put in its chunked form only on asking', () => {
  const list = Array.from({ length: E * E }, (_, i) => (i === E * E - 1 ? 8 : 0))
  const old = { id: 'g', kind: 'tiles', columns: E, rows: E, tiles: list }
  assert.equal(tileGridChunks.keptWhole?.(old), true)
  const { kept, chunks } = tileGridChunks.fromWhole!(old)
  assert.equal(kept.tiles, undefined)
  assert.deepEqual(Object.keys(chunks), ['1,1'])
  assert.equal(tileGridChunks.keptWhole?.(kept), false)
})

const { edgeCut, wholeCut } = await import('../src/shared/mapLayers/chunkCut')
const { GridChunksNotHeld, gridChunks } = await import('../src/shared/mapLayers/chunkGrid')
const { numberGrid } = await import('../src/shared/mapLayers/numberGrid')
const { typedGrid } = await import('../src/shared/mapLayers/typedGrid')
const { completeMapChunks, TILES_GRID, COLLISION_GRID } = await import('../src/shared/mapLayers/storedChunks')
const { storeMade, readStoredMade } = await import('../src/shared/mapGen/storedMap')
const { blankMap } = await import('../src/shared/graphTypes')

test('a chunk grid holds only its chunks, says which are held, and an edit shares every chunk it left', () => {
  const grid = numberGrid(edgeCut(8000 * C, 8000 * C), {}, (key) => key !== '5,5')
  assert.equal(grid.at(10, 10), 0)
  assert.equal(grid.held(10, 10), true)
  assert.equal(grid.held(5 * C, 5 * C), false, 'a chunk not held says so')
  const one = grid.set(999_999, 999_999, 4)
  assert.deepEqual(one.keys(), [LAST])
  assert.equal(one.chunk(LAST)!.length, C * C)
  const two = one.edit(['0,0'], (cells) => cells.set(1, 1, 3))
  assert.equal(two.chunk(LAST), one.chunk(LAST), 'a chunk the edit left is the same object')
  assert.equal(two.at(1, 1), 3)
  assert.equal(two.edit(['0,0'], (cells) => cells.set(1, 1, 3)), two, 'an edit that changes nothing gives the same grid')
  assert.deepEqual(two.edit(['0,0'], (cells) => cells.set(1, 1, 0)).keys(), [LAST], 'a chunk left empty is dropped')
  assert.throws(() => two.edit(['5,5'], () => undefined), GridChunksNotHeld, 'an edit of a chunk not held is refused')
  assert.throws(() => two.edit(['0,0'], (cells) => cells.set(E, 1, 2)), GridChunksNotHeld, 'a write outside the chunks given is refused')
})

test('a grid of whole chunks keeps every chunk a whole chunk big; a typed grid keeps NaN as nothing', () => {
  const paint = numberGrid(wholeCut(areaFrom0(E, E)), {}).set(E - 1, E - 1, 1)
  assert.equal(paint.chunk('1,1')!.length, C * C)
  assert.equal(paint.at(E - 1, E - 1), 1)
  const field = typedGrid(edgeCut(E, E), Float32Array, Number.NaN, {})
  assert.ok(Number.isNaN(field.at(0, 0)))
  const set = field.set(3, 3, 0.5)
  assert.ok(set.chunk('0,0') instanceof Float32Array)
  assert.ok(Number.isNaN(set.at(4, 3)), 'the rest of a written chunk is nothing')
  assert.deepEqual(set.set(3, 3, Number.NaN).keys(), [], 'a chunk set back to nothing is dropped')
})

test('a tile layer reads and writes its tiles through its grid, and refuses one not of whole chunks', () => {
  const ground = layer()
  const { [TILES_GRID]: tiles } = tileGridChunks.grids(ground as unknown as Record<string, unknown>)
  const next = tileGridChunks.withGrids(ground as unknown as Record<string, unknown>, { [TILES_GRID]: tiles.set(E + 10, E, 7) }) as unknown as TileLayerData
  assert.equal(tileAt(next, E + 10, E), 7)
  assert.deepEqual(Object.keys(next.chunks), ['1,1'])
  assert.throws(() => tileGridChunks.withGrids(ground as unknown as Record<string, unknown>, { [TILES_GRID]: numberGrid(edgeCut(8, 8), {}).set(1, 1, 3) }), /not a whole chunk/)
  assert.throws(() => tileGridChunks.withGrids(ground as unknown as Record<string, unknown>, { other: tiles }), /no grid/)
})

test('a complete map reads and writes its collision and its made grids through its grids, only the chunks changed', () => {
  const map = blankMap(2 * C, 2 * C, 1)
  map.tiles.fill(1)
  const stored = { id: 'L', kind: 'map', area: areaFrom0(2 * C, 2 * C), collision: { types: ['wall'], chunks: {} }, made: storeMade({ map, anchors: null, terrains: {}, goBetween: true, name: 'T' }) }
  const { kept, chunks } = completeMapChunks.split(stored)
  const small = { '0,0': { collision: new Array(32 * 32).fill(0) } }
  assert.throws(() => completeMapChunks.join(kept, small), /not a whole chunk/, 'paint cut to another chunk size is refused when read')
  assert.throws(() => completeMapChunks.check(kept, small), /not a whole chunk/, 'and when saved')
  const part = completeMapChunks.join(kept, { '1,1': chunks['1,1'] })
  const grids = completeMapChunks.grids(part)
  const tilesName = Object.keys(grids).find((name) => name.startsWith('made') && name.includes('"tiles"'))!
  const tiles = grids[tilesName]
  assert.equal(tiles.held(E, E), true)
  assert.equal(tiles.held(0, 0), false, 'a made chunk not held is not held in its grid')
  assert.equal(tiles.at(E, E), 1)
  const painted = grids[COLLISION_GRID].set(E, E, 1)
  const after = completeMapChunks.withGrids(part, { [COLLISION_GRID]: painted, [tilesName]: tiles.set(E, E, 5) })
  assert.deepEqual(Object.keys(gridChunks(completeMapChunks.grids(after)[COLLISION_GRID])), ['1,1'])
  const again = completeMapChunks.grids(after)[tilesName]
  assert.equal(again.at(E, E), 5)
  assert.equal(completeMapChunks.withGrids(part, { [tilesName]: tiles }), part, 'grids put back unchanged change nothing')
  const rest = Object.fromEntries(['0,0', '0,1', '1,0'].map((k) => [k, chunks[k]]))
  const whole = readStoredMade(completeMapChunks.join(after, rest).made as never)!
  assert.equal(whole.map.tiles[E * 2 * C + E], 5, 'the made map read whole has the change')
  assert.throws(() => completeMapChunks.withGrids(part, { made_nothing: tiles }), /no grid/)
})
