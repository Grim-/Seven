import test from 'node:test'
import assert from 'node:assert/strict'
import { PieceCanvasCache } from '../src/renderer/src/game/map/PieceCanvasCache'
import { MapLoadTracker } from '../src/renderer/src/components/maps/MapLoadGate'
import type { DrawContext } from '../src/renderer/src/game/map/paint'

const fakeCanvas = (width: number, height: number): HTMLCanvasElement => ({ width, height }) as unknown as HTMLCanvasElement
const fakeDraw = (): DrawContext => ({ tilesets: [], tile: { w: 32, h: 32 }, image: () => undefined, reader: {} as DrawContext['reader'] })

test('PieceCanvasCache hits on matching tiles/draw, invalidates on tile edit, and evicts LRU entries', () => {
  const cache = new PieceCanvasCache(2)
  const drawA = fakeDraw()
  const drawB = fakeDraw()
  const tiles1 = new Uint32Array([1, 2, 3, 4])
  const tiles2 = new Uint32Array([5, 6, 7, 8])
  const tiles3 = new Uint32Array([9, 10, 11, 12])

  const c1 = fakeCanvas(1024, 1024)
  const c2 = fakeCanvas(1024, 1024)
  const c3 = fakeCanvas(1024, 1024)

  cache.put('0,0', c1, tiles1, drawA)
  cache.put('1,0', c2, tiles2, drawA)

  // Hit on exact match (and refreshes '0,0' recency so '1,0' becomes LRU)
  assert.equal(cache.get('0,0', new Uint32Array([1, 2, 3, 4]), drawA, 1024, 1024), c1)
  // Miss when a tile changed
  assert.equal(cache.get('0,0', new Uint32Array([1, 99, 3, 4]), drawA, 1024, 1024), null)
  // Miss when draw context changed
  assert.equal(cache.get('0,0', new Uint32Array([1, 2, 3, 4]), drawB, 1024, 1024), null)

  // Adding a 3rd entry evicts '1,0' (LRU), keeping '0,0' and '2,0'
  cache.put('2,0', c3, tiles3, drawA)
  assert.equal(cache.size, 2)
  assert.equal(cache.get('1,0', tiles2, drawA, 1024, 1024), null)
  assert.equal(cache.get('0,0', tiles1, drawA, 1024, 1024), c1)
  assert.equal(cache.get('2,0', tiles3, drawA, 1024, 1024), c3)
})

test('MapLoadTracker stays unsettled until area, chunks, and all visible layer pieces finish, then latches settled', () => {
  const tracker = new MapLoadTracker(true)
  assert.equal(tracker.settled, false)
  assert.equal(tracker.eager, true)

  // Layer reports 4 pieces to draw; area and chunks not ready yet
  tracker.reportLayer('ground', 0, 4)
  tracker.setAreaReady()
  assert.equal(tracker.settled, false)

  // Chunks finish reading from disk, 2 of 4 pieces drawn
  tracker.setChunksReady()
  tracker.reportLayer('ground', 2, 4)
  assert.equal(tracker.settled, false)
  assert.deepEqual(tracker.progress, { chunksReady: true, done: 2, total: 4, settled: false })

  // All 4 pieces finish drawing -> settles immediately and disables eager mode
  tracker.reportLayer('ground', 4, 4)
  assert.equal(tracker.settled, true)
  assert.equal(tracker.eager, false)

  // Subsequent panning/editing (new undrawn pieces) NEVER re-triggers loading screen
  tracker.reportLayer('ground', 0, 8)
  assert.equal(tracker.settled, true)
})
