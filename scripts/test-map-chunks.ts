import { test } from 'node:test'
import assert from 'node:assert/strict'
import { areaFrom0 } from '../src/shared/mapLayers/area'
import { COLLISION_CHUNK as C, VIEW_PIECE, chunksInView, chunksSpan, piecesInView } from '../src/shared/mapLayers/chunk'

const tile = { w: 32, h: 32 }
/** A chunk's side, in pixels. */
const chunk = C * 32

test('with no view every chunk of the area is given, each a whole chunk', () => {
  const all = chunksInView(areaFrom0(2 * C + 6, C + 8), tile, null)
  assert.deepEqual(all.map((c) => c.key), ['0,0', '1,0', '2,0', '0,1', '1,1', '2,1'])
  assert.deepEqual(all.find((c) => c.key === '2,1'), { key: '2,1', column: 2 * C, row: C, columns: C, rows: C })
})

test('a big map is a handful of chunks', () => {
  assert.equal(chunksInView(areaFrom0(920, 920), tile, null).length, 64)
  assert.equal(chunksInView(areaFrom0(1000, 1000), tile, null).length, 64)
})

test('a view sees only the chunks within a piece of it, never past the area', () => {
  const area = areaFrom0(10 * C, 10 * C)
  const middle = chunksInView(area, tile, { x: 5.5 * chunk, y: 5.5 * chunk, w: 100, h: 100 })
  assert.deepEqual(middle.map((c) => c.key), ['5,5'], 'far from its edges, one chunk is enough')
  const corner = chunksInView(area, tile, { x: 5 * chunk + 10, y: 5 * chunk + 10, w: 100, h: 100 })
  assert.deepEqual(corner.map((c) => c.key), ['4,4', '5,4', '4,5', '5,5'], 'near a corner, those beside it too')
  assert.deepEqual(chunksInView(area, tile, { x: -500, y: -500, w: 100, h: 100 }).map((c) => c.key), ['0,0'])
  assert.deepEqual(chunksInView(areaFrom0(64, 64), tile, { x: 99999, y: 99999, w: 10, h: 10 }), [])
  assert.deepEqual(chunksSpan(corner, tile), { x: 4 * chunk, y: 4 * chunk, w: 2 * chunk, h: 2 * chunk })
  assert.equal(chunksSpan([], tile), null)
})

test('a view left of and above 0,0 sees the chunks an area has there', () => {
  const area = { column: -2 * C - 6, row: -C - 8, columns: 3 * C, rows: 2 * C }
  const seen = chunksInView(area, tile, { x: -2 * chunk + 10, y: -chunk + 10, w: 100, h: 100 })
  assert.deepEqual(seen.map((c) => c.key), ['-3,-2', '-2,-2', '-3,-1', '-2,-1'])
  assert.deepEqual(seen[0], { key: '-3,-2', column: -3 * C, row: -2 * C, columns: C, rows: C })
})

test('a chunk is drawn in small pieces, only those in view, and together they cover it once', () => {
  const [, first] = chunksInView({ column: -C, row: 0, columns: 2 * C, rows: C }, tile, null)
  const all = piecesInView(first, tile, null)
  assert.equal(all.length, (C / VIEW_PIECE) ** 2)
  assert.equal(new Set(all.map((p) => p.key)).size, all.length)
  assert.ok(all.every((p) => p.column >= first.column && p.column + p.columns <= first.column + C && p.row >= first.row && p.row + p.rows <= first.row + C))
  assert.deepEqual(piecesInView(first, tile, { x: 0, y: 0, w: 32, h: 32 }).map((p) => p.key), ['0,0', '1,0', '0,1', '1,1'])
  assert.deepEqual(piecesInView(first, tile, { x: 9 * chunk, y: 0, w: 32, h: 32 }), [])
})
