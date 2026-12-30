import test from 'node:test'
import assert from 'node:assert/strict'
import { PieceCanvasCache } from '../src/renderer/src/game/map/PieceCanvasCache'
import { MapLoadTracker } from '../src/renderer/src/components/maps/MapLoadGate'
import type { DrawContext } from '../src/renderer/src/game/map/paint'
import { WorkTracker } from '../src/shared/work'

const fakeCanvas = (width: number, height: number): HTMLCanvasElement => ({ width, height }) as unknown as HTMLCanvasElement
const fakeDraw = (): DrawContext => ({ tilesets: [], tile: { w: 32, h: 32 }, image: () => undefined, reader: {} as DrawContext['reader'] })

const MB = 1024 * 1024
const unread = (): never => assert.fail('its tiles need not be read')

test('a square out of view is given back while it shows the same, and let go once it does not', () => {
  const cache = new PieceCanvasCache(8 * MB)
  const draw = fakeDraw()
  const tiles = new Uint32Array([1, 2, 3, 4])
  const kept = () => {
    const canvas = fakeCanvas(1024, 1024)
    cache.put('ground|0,0', canvas, { tiles, draw, stamp: '1|1' })
    return canvas
  }

  const same = kept()
  assert.equal(cache.take('ground|0,0', '1|1', draw, 1024, 1024, unread)?.canvas, same)
  assert.equal(cache.size, 0, 'on screen it is the only copy')
  assert.equal(same.width, 1024)

  // Its chunk changed, but this square of it did not.
  kept()
  assert.equal(cache.take('ground|0,0', '2|1', draw, 1024, 1024, () => null), null, 'not known while it cannot be read')
  assert.equal(cache.take('ground|0,0', '2|1', draw, 1024, 1024, () => new Uint32Array(tiles))?.stamp, '2|1')

  const edited = kept()
  assert.equal(cache.take('ground|0,0', '2|1', draw, 1024, 1024, () => new Uint32Array([1, 99, 3, 4])), null)
  assert.equal(edited.width, 0)
  const redrawn = kept()
  assert.equal(cache.take('ground|0,0', '1|1', fakeDraw(), 1024, 1024, unread), null)
  assert.equal(redrawn.width, 0)

  // Only hidden, it takes back its own canvas, unless that was let go.
  const hidden = kept()
  assert.equal(cache.takeBack('ground|0,0', hidden), true)
  assert.equal(hidden.width, 1024)
  const cleared = kept()
  cache.clear()
  assert.equal(cleared.width, 0)
  assert.equal(cache.takeBack('ground|0,0', cleared), false)
})

test('squares out of view keep to their memory: the oldest go first, or the furthest once the view is known', () => {
  const draw = fakeDraw()
  const shown = { tiles: new Uint32Array([1]), draw, stamp: '1|1' }
  const oldest = new PieceCanvasCache(8 * MB)
  const first = fakeCanvas(1024, 1024)
  oldest.put('ground|0,0', first, shown)
  oldest.put('ground|1,0', fakeCanvas(1024, 1024), shown)
  oldest.put('ground|2,0', fakeCanvas(1024, 1024), shown)
  assert.equal(oldest.size, 2)
  assert.equal(first.width, 0)

  const cache = new PieceCanvasCache(8 * MB)
  cache.setViewportChunkCenter(0.5, 0.5)
  const far = fakeCanvas(1024, 1024)
  cache.put('ground|20,20', far, shown)
  cache.put('ground|1,0', fakeCanvas(1024, 1024), shown)
  cache.put('ground|3,0', fakeCanvas(1024, 1024), shown)
  assert.equal(far.width, 0)
  assert.ok(cache.take('ground|1,0', '1|1', draw, 1024, 1024, unread) && cache.take('ground|3,0', '1|1', draw, 1024, 1024, unread))

  // Smaller squares take less, so more are kept: all of a view of 16-pixel tiles.
  const small = new PieceCanvasCache()
  for (let i = 0; i < 192; i++) small.put(`ground|${i},0`, fakeCanvas(512, 512), shown)
  assert.equal(small.size, 192)
  small.setMaxBytes(10 * MB)
  assert.equal(small.size, 10)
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

test('WorkTracker marks blocking work and aborts cancellable work on stop', () => {
  const tracker = new WorkTracker({ prefix: 't-', failed: () => {}, later: () => {} })
  let stopped = false
  const preview = tracker.start({ label: 'Preview', area: 'maps', subject: 'm1' })
  const paint = tracker.start({
    label: 'Painting',
    area: 'maps',
    unit: 'tiles',
    total: 208000,
    subject: 'm1',
    blocking: true,
    cancellable: true,
    cancel: () => {
      stopped = true
    }
  })

  const items = tracker.list()
  assert.equal(items.find((i) => i.id === preview.id)?.blocking, false)
  const paintItem = items.find((i) => i.id === paint.id)
  assert.equal(paintItem?.blocking, true)
  assert.equal(paintItem?.cancellable, true)

  paint.step(1500)
  assert.equal(tracker.list().find((i) => i.id === paint.id)?.done, 1500)

  assert.equal(tracker.cancel(paint.id), true)
  assert.equal(stopped, true)
  assert.equal(paint.signal.aborted, true)
  paint.end()
  assert.equal(tracker.list().find((i) => i.id === paint.id)?.state, 'cancelled')
  preview.end()
})
