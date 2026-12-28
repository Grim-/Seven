import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseHTML } from 'linkedom'
import type { Container } from 'pixi.js'
import type { AssetManager } from '../src/renderer/src/game/engine/AssetManager'
import type { HeldMap } from '../src/shared/mapLayers'
import type { Transport } from '../src/shared/transport'
import { COLLISION_CHUNK as C } from '../src/shared/mapLayers/chunk'
import { stored, walled } from './support/heldMapFixture'

/** The window's spare time, given by hand: each `idle()` runs the one draw it has time for. */
let spare: ((deadline: { timeRemaining(): number }) => void)[] = []
const nothing = () => undefined
const { document } = parseHTML('<!doctype html><html><head></head><body></body></html>')
Object.assign(globalThis, {
  window: Object.assign(globalThis, { location: { search: '', hash: '', href: 'http://seven/' }, addEventListener: nothing, removeEventListener: nothing, matchMedia: () => ({ matches: false, addEventListener: nothing }) }),
  localStorage: { getItem: () => null, setItem: nothing, removeItem: nothing },
  document,
  requestIdleCallback: (run: (typeof spare)[number]) => spare.push(run)
})
const idle = (): boolean => {
  const run = spare.shift()
  run?.({ timeRemaining: () => 0 })
  return Boolean(run)
}
const idleAll = () => {
  while (idle());
}

// The map's drawing reads the stores: they get a transport that reaches nothing.
const { registerTransport, startTransport } = await import('../src/renderer/src/lib/transport')
const never = () => new Promise<never>(nothing)
registerTransport(() => ({ capabilities: {}, allows: () => false, engine: never, main: never, on: () => nothing }) as unknown as Transport)
startTransport()
// Read first: it and the kinds' registry import each other.
await import('../src/renderer/src/components/entries/EntrySlate')
const { Camera } = await import('../src/renderer/src/game/engine/Camera')
const { MapView } = await import('../src/renderer/src/game/map/MapView')
const { LIVE_VIEW_TILES, LiveMapCamera } = await import('../src/renderer/src/components/maps/LiveMapCamera')
const { mapSpace } = await import('../src/shared/mapLayers/completeMap')

const tile = { w: 16, h: 16 }
const screen = { w: 1600, h: 900 }
const big = { x: 0, y: 0, w: 1000 * tile.w, h: 1000 * tile.h }
const shownTiles = (camera: InstanceType<typeof Camera>) => camera.frame.w / camera.view.scale / tile.w

const stage = (area = big) => {
  const camera = new Camera()
  camera.setScreen(screen)
  camera.setArea(area, tile)
  return camera
}

test("Play's camera zooms no further out than the studios' live map, however it is asked to", () => {
  const camera = stage()
  camera.fit(false)
  assert.ok(Math.abs(shownTiles(camera) - LIVE_VIEW_TILES) < 1e-6)
  assert.equal(camera.fitsWhole, false)
  for (let i = 0; i < 40; i++) camera.zoomAt(1 / 1.25, { x: 800, y: 450 }, false)
  assert.ok(Math.abs(shownTiles(camera) - LIVE_VIEW_TILES) < 1e-6)
  const fit = { x: 0, y: 0, scale: camera.fitView().zoom }
  assert.ok(Math.abs(camera.zoom - new LiveMapCamera(tile).limits(fit, screen).min) < 1e-12, 'the same limit in both')
})

test('a view kept from before the limit comes in without losing where it looked', () => {
  const camera = stage()
  const zoom = 0.02
  camera.set({ zoom, x: 800 - 4000 * zoom, y: 450 - 6000 * zoom })
  const at = camera.toWorld({ x: 800, y: 450 })
  assert.ok(Math.abs(at.x - 4000) < 1e-6 && Math.abs(at.y - 6000) < 1e-6)
  assert.ok(shownTiles(camera) <= LIVE_VIEW_TILES + 1e-6)
})

test('a small map is still shown whole, and a bigger window keeps to the limit', () => {
  const small = stage({ x: 0, y: 0, w: 40 * tile.w, h: 30 * tile.h })
  assert.equal(small.fitsWhole, true)
  const camera = stage()
  camera.fit(false)
  camera.setScreen({ w: 3200, h: 1800 })
  assert.ok(shownTiles(camera) <= LIVE_VIEW_TILES + 1e-6)
})

test('a minimap watches and steers the stage', () => {
  const camera = stage()
  let told = 0
  const stop = camera.subscribe(() => told++)
  const before = camera.view
  assert.equal(camera.view, before, 'the same view until it moves')
  camera.lookAt({ x: 3000, y: 2000 }, undefined, false)
  assert.equal(told, 1)
  assert.notEqual(camera.view, before)
  const at = camera.toWorld({ x: screen.w / 2, y: screen.h / 2 })
  assert.ok(Math.abs(at.x - 3000) < 1e-6 && Math.abs(at.y - 2000) < 1e-6)
  stop()
  camera.panBy(5, 5)
  assert.equal(told, 1)
})

const noPictures = { useAll: async () => new Map(), releaseAll: () => undefined } as unknown as AssetManager

async function playing() {
  const kept = stored(walled())
  const view = await MapView.load(mapSpace(kept.outline, 'land'), noPictures, kept.held, () => undefined)
  view.zoomed(1)
  return { ...kept, view }
}
const ground = (view: { root: Container }): Container => {
  let at = view.root
  while (at.children.length === 1) at = at.children[0] as Container
  return at
}
const twoSquares = { x: 0, y: 0, w: 63 * 16, h: 31 * 16 }
const read = (held: HeldMap) => held.need([{ space: 'land', column: 0, row: 0, columns: 1, rows: 1 }])

test('the stage draws a map a square at a time in spare time, and says when it is done', async () => {
  const { held, view } = await playing()
  await read(held)
  const told: boolean[] = []
  view.onPainted = (all) => told.push(all)
  view.show(twoSquares)
  assert.equal(view.painted, false)
  assert.equal(told.length, 0, 'nothing is drawn at once')
  idle()
  view.show(twoSquares)
  assert.equal(told.length, 1, 'one square for each bit of spare time')
  idleAll()
  assert.equal(view.painted, true)
  assert.equal(told.at(-1), true)
  assert.equal(told.filter(Boolean).length, 1)
  view.show(twoSquares)
  assert.equal(view.painted, true, 'what is drawn is not drawn again')
  view.destroy()
})

test('squares scrolled past before their turn are never drawn', async () => {
  const { held, view } = await playing()
  await read(held)
  let drawn = 0
  view.onPainted = () => drawn++
  view.show(twoSquares)
  view.show({ x: C * 16 * 3, y: 0, w: 100, h: 100 })
  assert.equal(view.painted, true)
  idleAll()
  assert.equal(drawn, 0)
  view.destroy()
})

test('a changed chunk redraws only the squares that changed', async () => {
  const { held, view, outline, parts } = await playing()
  await read(held)
  view.show(twoSquares)
  idleAll()
  const before = [...ground(view).children]
  assert.ok(before.length >= 2)
  const chunk = parts.ground['0,0'] as number[] | Uint32Array
  const next = Array.from(chunk)
  next[0] = 2
  parts.ground['0,0'] = next
  held.refresh(
    { ...outline },
    Object.fromEntries(Object.entries(parts).map(([id, kept]) => [id, { chunks: Object.keys(kept), versions: Object.fromEntries(Object.keys(kept).map((k) => [k, id === 'ground' && k === '0,0' ? '2' : '1'])) }]))
  )
  view.show(twoSquares)
  assert.deepEqual([...ground(view).children], before, 'what was drawn stays while the chunk is read')
  await read(held)
  view.show(twoSquares)
  idleAll()
  const after = [...ground(view).children]
  assert.equal(after.length, before.length)
  assert.equal(before.filter((square) => !after.includes(square)).length, 1)
  view.destroy()
})
