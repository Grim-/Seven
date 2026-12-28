import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { deflateSync } from 'node:zlib'
import type { TileLayerData } from '../src/shared/maps'
import { areaFrom0 } from '../src/shared/mapLayers/area'
import { COLLISION_CHUNK as C } from '../src/shared/mapLayers/chunk'
import { TileWriter } from '../src/shared/mapLayers/tileGrid'
import { OVERVIEW_PIXELS, overviewChildren, overviewKeyOf, overviewKeysOver, overviewLevel, overviewLevels, overviewParent } from '../src/shared/mapLayers/overview'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-map-overview-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

/** A PNG `width` × `height` of RGBA pixels (CRCs left zero: the reader does not check them). */
function png(width: number, height: number, rgba: number[]): Buffer {
  const chunk = (name: string, data: Buffer) => {
    const head = Buffer.alloc(8)
    head.writeUInt32BE(data.length, 0)
    head.write(name, 4, 'ascii')
    return Buffer.concat([head, data, Buffer.alloc(4)])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const rows: number[] = []
  for (let y = 0; y < height; y++) rows.push(0, ...rgba.slice(y * width * 4, (y + 1) * width * 4))
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.from(rows))), chunk('IEND', Buffer.alloc(0))])
}

test('levels, keys and zoom pick the overview a view draws', () => {
  assert.equal(overviewLevels(areaFrom0(C, C)), 1, 'one chunk is one level')
  assert.equal(overviewLevels(areaFrom0(64 * C, C)), 7, 'sixty-four chunks across reach one picture in seven levels')
  assert.equal(overviewKeyOf('5,3', 1), '2,1')
  assert.deepEqual(overviewChildren('2,1'), ['4,2', '5,2', '4,3', '5,3'])
  assert.equal(overviewLevel(1, { w: 32, h: 32 }), null, 'close up the chunks are drawn')
  assert.equal(overviewLevel(4 / 32, { w: 32, h: 32 }), null, 'and while a tile is more than three pixels')
  assert.equal(overviewLevel(3 / 32, { w: 32, h: 32 }), 0, 'from three pixels a tile the finest pictures are drawn')
  assert.equal(overviewLevel(1 / 32, { w: 32, h: 32 }), 0, 'down to a pixel a tile')
  assert.equal(overviewLevel(1 / 128, { w: 32, h: 32 }), 2, 'four times further out draws two levels up')
  assert.deepEqual(overviewKeysOver(areaFrom0(3 * C + 4, C + 8), 1, { column: 0, row: 0, columns: 1000, rows: 1000 }), ['0,0', '1,0'], 'kept to the map')
})

test('a picture up is the opacity-weighted average of the four below it', () => {
  const solid = (r: number, a: number) => Uint8Array.from({ length: OVERVIEW_PIXELS * OVERVIEW_PIXELS * 4 }, (_, i) => (i % 4 === 3 ? a : i % 4 === 0 ? r : 0))
  const up = overviewParent([solid(200, 255), solid(100, 255), null, solid(0, 0)])
  assert.equal(up[0], 200, 'the top-left quarter comes from the first child')
  assert.equal(up[(OVERVIEW_PIXELS / 2) * 4], 100, 'the top-right quarter from the second')
  assert.equal(up[((OVERVIEW_PIXELS / 2) * OVERVIEW_PIXELS) * 4 + 3], 0, 'a missing child leaves its quarter clear')
})

test('a stored map keeps its overview from its tiles, and only what a save changed is drawn again', async () => {
  const { data } = await import('../src/engine/data/hub')
  const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
  const { maps } = await import('../src/engine/maps/store')
  const picture = data.assets.registerBytes('tiles.png', png(4, 2, [255, 0, 0, 255, 255, 0, 0, 255, 0, 0, 255, 255, 0, 0, 255, 255, 255, 0, 0, 255, 255, 0, 0, 255, 0, 0, 255, 255, 0, 0, 255, 255]), { tool: null, sessionId: null, original: null })
  const tileset = { id: 'ts', name: 'Tiles', image: picture.id, first: 1, tile: { w: 2, h: 2 }, columns: 2, count: 2, margin: 0, spacing: 0 }
  const base = completeMapLayer('Land', 2 * C, C)
  const ground = base.layers[0] as TileLayerData
  const writer = new TileWriter(ground, base.area)
  writer.set(0, 0, 1)
  writer.set(C + 8, 5, 2)
  const map = maps.create('Painted', { tile: { w: 2, h: 2 }, tilesets: [tileset], layers: [{ ...base, layers: [writer.done(ground)] }] })
  assert.equal(maps.outline(map.id)!.overview, true, 'a new map has its overview')
  const level0 = maps.overview(map.id, base.id, 0, ['0,0', '1,0'])
  const first = Buffer.from(level0['0,0']!, 'base64')
  assert.deepEqual([...first.subarray(0, 4)], [255, 0, 0, 255], 'a tile is drawn in its average colour')
  const second = Buffer.from(level0['1,0']!, 'base64')
  assert.deepEqual([...second.subarray((5 * OVERVIEW_PIXELS + 8) * 4, (5 * OVERVIEW_PIXELS + 8) * 4 + 4)], [0, 0, 255, 255], 'each chunk keeps its own tiles')
  const top = Buffer.from(maps.overview(map.id, base.id, 1, ['0,0'])['0,0']!, 'base64')
  assert.deepEqual([...top.subarray(0, 4)], [255, 0, 0, 64], 'the level up averages the tile with the clear ones beside it')
  // Pictures made for another chunk size are no overview: nothing is drawn from them, and the map can still be deleted.
  for (const file of fs.readdirSync(maps.chunkDir(map.id) + '.overview', { recursive: true, encoding: 'utf8' })) {
    if (file.endsWith('.rgba')) fs.writeFileSync(path.join(maps.chunkDir(map.id) + '.overview', file), new Uint8Array(32 * 32 * 4))
  }
  assert.equal(maps.outline(map.id)!.overview, false, 'pictures of another size are not its overview')
  assert.equal(maps.remove(map.id), true)
  assert.equal(fs.existsSync(maps.chunkDir(map.id) + '.overview'), false, 'a removed map loses its overview')
})
