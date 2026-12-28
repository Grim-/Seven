import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allocations, countedMap } from './support/countingHost'
import type { TerrainSource } from '../src/shared/game/mapTerrain'
import type { MapLayerData, TileLayerData } from '../src/shared/maps'

const { areaTerrain, chunkedTerrainShares, chunkedMapTerrain } = await import('../src/shared/game/mapTerrain')
const { areaFrom0, HeldMap } = await import('../src/shared/mapLayers')
const { TileWriter, tileAt } = await import('../src/shared/mapLayers/tileGrid')
const { COLLISION_CHUNK: C, chunkKeysOver, chunksInView } = await import('../src/shared/mapLayers/chunk')
const { overviewKeysOver, overviewLevels } = await import('../src/shared/mapLayers/overview')
const { mapSpace } = await import('../src/shared/mapLayers/completeMap')
/** The counted map's one map layer, as its space. */
const land = (outline: ReturnType<typeof countedMap>['outline']) => mapSpace(outline, 'land')

/** Tile 1 is grass (land), tile 2 water. */
const source: TerrainSource = {
  atlas: (id) => (id === 'ground.png' ? ({ tileTerrain: { 0: 'grass', 1: 'water' } } as never) : undefined),
  terrainType: (id) => (id === 'grass' ? { id, label: id, group: 'land' } : id === 'water' ? { id, label: id, group: 'water' } : null) as never
}

/** One chunk's tiles: grass with water down its first column. */
const chunk = (): number[] => Array.from({ length: C * C }, (_, i) => (i % C === 0 ? 2 : 1))

/** The largest array any of this work may make: one chunk's worth, four times over (a chunk and its neighbours' edges). */
const MOST = C * C * 4
const SIZES = [2 * C, 1_000_000] as const

/** Runs `work` on a small and a huge map holding the same two chunks, and checks both read the same chunks and make arrays no bigger. */
async function sameOnBoth<T>(work: (made: ReturnType<typeof countedMap>) => T | Promise<T>): Promise<{ results: T[]; reads: string[][] }> {
  const results: T[] = []
  const reads: string[][] = []
  const largest: number[] = []
  for (const size of SIZES) {
    const made = countedMap(size, size, { '0,0': chunk(), '1,1': chunk() })
    const run = await allocations(MOST, () => work(made))
    results.push(run.result)
    reads.push([...made.host.reads].sort())
    largest.push(run.largest)
  }
  assert.deepEqual(reads[0], reads[1], 'the same chunks are read on a small map and a huge one')
  assert.equal(largest[0], largest[1], 'the largest array made is the same on a small map and a huge one')
  return { results, reads }
}

test('an area of terrain reads only the chunks it reaches, whatever the map size', async () => {
  const { results, reads } = await sameOnBoth(({ outline, host }) => areaTerrain(land(outline), source, host.read, { column: C - 2, row: C - 2, columns: 8, rows: 8 }, true))
  assert.deepEqual(reads[0], ['ground|0,0', 'ground|0,1', 'ground|1,0', 'ground|1,1'])
  assert.deepEqual(results[0]!.rows, results[1]!.rows, 'the same tiles')
  // The area's third row and column are the first of chunk 1,1; above them (chunk 1,0) the map keeps nothing.
  assert.equal(results[0]!.rows![2][2], results[0]!.types.indexOf('water'), 'the first column of a chunk is water')
})

test('terrain shares and terrain read only the chunks the map keeps', async () => {
  const { reads } = await sameOnBoth(({ outline, host }) => chunkedTerrainShares(land(outline), source, host.read))
  assert.deepEqual(reads[0], ['ground|0,0', 'ground|1,1'])
  const terrain = await sameOnBoth(({ outline, host }) => [...chunkedMapTerrain(land(outline), source, host.read)!.grid.keys()].sort())
  assert.deepEqual(terrain.results[0], terrain.results[1])
})

test('a held map loads only the chunks an area reaches', async () => {
  const { results } = await sameOnBoth(async ({ outline, host, ground }) => {
    const held = new HeldMap(outline, host.layers(), async (want) => host.fetch(want))
    await held.need([{ space: 'land', column: 0, row: 0, columns: C + 8, rows: C + 8 }])
    const layer = (held.map().layers[0] as { layers: TileLayerData[] }).layers[0]
    return [held.holds(ground, '1,1'), held.tile(layer, C, C + 1)]
  })
  assert.deepEqual(results[0], [true, 2])
})

test('painting a tile writes one chunk, and the keys and overviews over a view are the same count', async () => {
  const { results } = await sameOnBoth(({ outline }) => {
    const { area, layers } = outline.layers[0] as MapLayerData
    const ground = layers[0] as TileLayerData
    const writer = new TileWriter(ground, area)
    writer.set(C + 8, C + 8, 2)
    const done = writer.done(ground)
    return {
      painted: [Object.keys(done.chunks), tileAt(done, C + 8, C + 8)],
      keys: chunkKeysOver({ column: 10, row: 10, columns: C + 20, rows: C + 20 }, area).length,
      view: chunksInView(area, { w: 16, h: 16 }, { x: 0, y: 0, w: 400, h: 300 }).length,
      overview: overviewKeysOver(area, 1, { column: 0, row: 0, columns: 2 * C, rows: 2 * C }).length
    }
  })
  assert.deepEqual(results[0], results[1])
  assert.ok(overviewLevels(areaFrom0(1_000_000, 1_000_000)) > overviewLevels(areaFrom0(2 * C, 2 * C)), 'a huge map has more overview levels, each read by view')
})

test('the allocation guard fails a grid as big as the map', async () => {
  await assert.rejects(allocations(MOST, () => new Uint32Array(1_000_000)), /at most/)
  await assert.rejects(allocations(MOST, () => Array.from({ length: 1_000_000 }, () => 0)), /at most/)
})
