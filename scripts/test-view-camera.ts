import { test } from 'node:test'
import assert from 'node:assert/strict'
import { easeOut, fitView, heldInEdge, panSpeed, pinchedView, pinchOf, viewBetween, withinZoom } from '../src/renderer/src/components/space/viewMotion'
import { ViewCamera, type CameraDriver, type View } from '../src/renderer/src/components/space/ViewCamera'
import { MapCamera } from '../src/renderer/src/components/play/worldMap/MapCamera'
import { LIVE_VIEW_TILES, LiveMapCamera } from '../src/renderer/src/components/maps/LiveMapCamera'
import { areaFrom0 } from '../src/shared/mapLayers/area'
import { chunksInView } from '../src/shared/mapLayers/chunk'

const frame = { w: 400, h: 300 }
const size = { x: 0, y: 0, w: 1000, h: 500 }
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≈ ${b}`)
const mid = (v: View) => ({ x: (frame.w / 2 - v.x) / v.scale, y: (frame.h / 2 - v.y) / v.scale })

test('the whole fits the frame, in the middle', () => {
  const v = fitView(size, frame)
  close(v.scale, 0.4 * 0.96)
  close(mid(v).x, 500)
  close(mid(v).y, 250)
})

test('a map that starts left of and above 0,0 is fitted and held by its own box', () => {
  const box = { x: -600, y: -200, w: 1000, h: 500 }
  const v = fitView(box, frame)
  close(v.scale, 0.4 * 0.96)
  close(mid(v).x, -100)
  close(mid(v).y, 50)
  close(mid(heldInEdge({ scale: 1, x: 5000, y: 5000 }, frame, box)).x, -600)
  close(mid(heldInEdge({ scale: 1, x: -5000, y: -5000 }, frame, box)).y, 300)
})

test('zoom is held inside its limits, keeping the point it zooms about still', () => {
  const v = withinZoom({ scale: 10, x: 0, y: 0 }, { min: 0.5, max: 2 }, { x: 100, y: 50 })
  assert.equal(v.scale, 2)
  const before = { x: (100 - 0) / 10, y: (50 - 0) / 10 }
  close((100 - v.x) / v.scale, before.x)
  close((50 - v.y) / v.scale, before.y)
  assert.deepEqual(withinZoom({ scale: 1, x: 3, y: 4 }, { min: 0.5, max: 2 }, { x: 0, y: 0 }), { scale: 1, x: 3, y: 4 })
})

test('the middle of the view stays on the map, a drag past the edge gives only a little', () => {
  const far = { scale: 1, x: 500, y: 0 }
  assert.equal(heldInEdge(far, frame, size).x, 200, 'held at the edge outright')
  close(heldInEdge(far, frame, size, true).x, 200 + 300 * 0.3)
  const inside = { scale: 1, x: -100, y: -50 }
  assert.deepEqual(heldInEdge(inside, frame, size), inside, 'inside the edge nothing changes')
})

test('a jump eases from one view to the other, zooming by ratio', () => {
  const from = { scale: 1, x: 0, y: 0 }
  const to = { scale: 4, x: -600, y: -300 }
  assert.deepEqual(viewBetween(from, to, frame, 0), from)
  const end = viewBetween(from, to, frame, 1)
  close(end.scale, 4)
  close(end.x, to.x)
  close(viewBetween(from, to, frame, 0.5).scale, 2)
  assert.equal(easeOut(0), 0)
  assert.equal(easeOut(1), 1)
  assert.ok(easeOut(0.5) > 0.5, 'quick at first')
})

test('a pan let go carries on at the speed of its last moves', () => {
  assert.deepEqual(panSpeed([{ x: 0, y: 0, t: 0 }, { x: 40, y: -20, t: 20 }]), { x: 2, y: -1 })
  assert.deepEqual(panSpeed([{ x: 5, y: 5, t: 3 }]), { x: 0, y: 0 })
})

test('a pinch zooms by how the fingers spread, the point between them staying under them', () => {
  const origin = { scale: 1, x: 0, y: 0 }
  const start = pinchOf({ x: 100, y: 100 }, { x: 200, y: 100 })
  const now = pinchOf({ x: 50, y: 120 }, { x: 250, y: 120 })
  const v = pinchedView(origin, start, now, { min: 0.1, max: 10 })
  close(v.scale, 2)
  close((now.mid.x - v.x) / v.scale, 150)
  close((now.mid.y - v.y) / v.scale, 100)
  assert.equal(pinchedView(origin, start, now, { min: 0.1, max: 1.5 }).scale, 1.5)
})

/** A camera on a pretend viewport that takes every move as asked. */
function steered(camera: ViewCamera, view: View): { moves: { next: View; ease: boolean }[] } {
  const seen = { moves: [] as { next: View; ease: boolean }[] }
  let now = view
  const driver: CameraDriver = {
    view: () => now,
    frame: () => frame,
    go: (next, ease) => {
      now = next
      seen.moves.push({ next, ease })
    },
    fit: () => undefined
  }
  camera.attach(driver)
  return seen
}

test('a camera steers its viewport: pans, zooms about the middle, and eases to a spot or a box', () => {
  const camera = new ViewCamera()
  const seen = steered(camera, { scale: 1, x: 0, y: 0 })
  camera.panBy(30, -10)
  assert.deepEqual(seen.moves.at(-1), { next: { scale: 1, x: -30, y: 10 }, ease: false })
  const before = mid(camera.view!)
  camera.zoomBy(2)
  close(mid(camera.view!).x, before.x)
  close(camera.view!.scale, 2)
  camera.lookAt({ x: 10, y: 20 })
  assert.equal(seen.moves.at(-1)!.ease, true)
  close(mid(camera.view!).x, 10)
  camera.lookAtBox({ x: 0, y: 0, w: 400, h: 100 })
  close(camera.view!.scale, 0.8)
  close(mid(camera.view!).x, 200)
})

test('an unattached camera does nothing; listeners hear the viewport report', () => {
  const camera = new ViewCamera()
  camera.panBy(1, 1)
  assert.equal(camera.view, null)
  let heard = 0
  const off = camera.subscribe(() => heard++)
  camera.report()
  off()
  camera.report()
  assert.equal(heard, 1)
})

test('a live map zoomed all the way out reads a few chunks, wherever it looks and however big the map is', () => {
  const tile = { w: 32, h: 32 }
  const screen = { w: 1920, h: 1080 }
  const area = areaFrom0(100_000, 100_000)
  const whole = fitView({ x: 0, y: 0, w: area.columns * tile.w, h: area.rows * tile.h }, screen)
  const { min } = new LiveMapCamera(tile).limits(whole, screen)
  close(screen.w / (min * tile.w), LIVE_VIEW_TILES)
  const maxChunks = Math.ceil(LIVE_VIEW_TILES / 128 + 2) ** 2
  for (let shift = 0; shift < 128; shift += 7) {
    const view = { x: (5000 + shift) * tile.w, y: (5000 + shift) * tile.h, w: screen.w / min, h: screen.h / min }
    assert.ok(chunksInView(area, tile, view).length <= maxChunks)
  }
  const small = new LiveMapCamera({ w: 4000, h: 4000 }).limits(fitView(size, frame), frame)
  assert.ok(small.max >= small.min)
})

test('the world map zooms out to the whole map layer and in to a few tiles across, its edge held', () => {
  const camera = new MapCamera({ w: 32, h: 32 })
  const fit = fitView(size, frame)
  assert.deepEqual(camera.limits(fit, frame), { min: fit.scale, max: 400 / (32 * 8) })
  assert.equal(camera.holdsEdge, true)
  assert.equal(new ViewCamera().holdsEdge, false)
  const tiny = new MapCamera({ w: 4000, h: 4000 })
  assert.equal(tiny.limits(fit, frame).max, fit.scale, 'never nearer than the whole when a tile outgrows the frame')
})
