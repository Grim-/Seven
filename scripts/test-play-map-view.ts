import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseHTML } from 'linkedom'
import type { Container, Graphics } from 'pixi.js'
import type { MapToken } from '../src/renderer/src/components/maps/TokenLayer'
import type { GameEngine } from '../src/renderer/src/game/engine/GameEngine'
import type { PaintContext } from '../src/renderer/src/game/map/paint'
import type { TileLayerData } from '../src/shared/maps'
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
const { Loop } = await import('../src/renderer/src/game/engine/Loop')
const { MapView } = await import('../src/renderer/src/game/map/MapView')
const { LIVE_VIEW_TILES, LiveMapCamera } = await import('../src/renderer/src/components/maps/LiveMapCamera')
const { paintTileChunk } = await import('../src/renderer/src/game/map/paintTiles')
const { TokenView, redrawTokens } = await import('../src/renderer/src/game/explore/TokenView')
const { Rectangle, Sprite, Texture, TextureSource } = await import('pixi.js')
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

test('an easing camera moves on every frame drawn, while the game keeps its fixed steps', () => {
  const real = { performance: globalThis.performance, ask: globalThis.requestAnimationFrame, drop: globalThis.cancelAnimationFrame }
  let now = 0
  let next: FrameRequestCallback = nothing
  Object.defineProperty(globalThis, 'performance', { value: { now: () => now }, configurable: true, writable: true })
  Object.assign(globalThis, { requestAnimationFrame: (run: FrameRequestCallback) => ((next = run), 1), cancelAnimationFrame: nothing })
  try {
    for (const hz of [60, 144]) {
      const camera = stage()
      camera.fit(false)
      camera.zoomAt(4, { x: 800, y: 450 })
      const zooms: number[] = [camera.zoom]
      let steps = 0
      const loop = new Loop(() => steps++, (dt) => camera.update(dt), () => zooms.push(camera.zoom))
      now = 0
      loop.start()
      // Frames come a hair early and late in turn, as a display's do.
      for (let i = 1; i <= 12; i++) {
        now = (i * 1000) / hz + (i % 2 ? -0.1 : 0.1)
        next(now)
      }
      loop.stop()
      for (let i = 1; i < zooms.length; i++) assert.ok(zooms[i] > zooms[i - 1], `${hz} Hz: frame ${i} moved`)
      assert.equal(steps, Math.floor((now / 1000) * 60 + 1e-9), `${hz} Hz: the game's own steps`)
    }
  } finally {
    Object.defineProperty(globalThis, 'performance', { value: real.performance, configurable: true, writable: true })
    Object.assign(globalThis, { requestAnimationFrame: real.ask, cancelAnimationFrame: real.drop })
  }
})

test('the stage moves as one: its world is a render group', () => {
  assert.equal(new Camera().world.isRenderGroup, true)
})

const sheetOf = (w: number, h: number) => new Texture({ source: new TextureSource({ width: w, height: h }) })
const tileOf = (sheet: InstanceType<typeof Texture>, x: number, y: number, w = 16, h = 16) => new Texture({ source: sheet.source, frame: new Rectangle(x, y, w, h) })

/** Paints one row of tiles, `gids` naming them, from `tiles`. */
const paintRow = (gids: number[], tiles: Record<number, InstanceType<typeof Texture>>, sheets: InstanceType<typeof Texture>[]) =>
  paintTileChunk(
    { name: 'Ground' } as TileLayerData,
    { map: { tile }, textures: new Map(sheets.map((s, i) => [String(i), s])), tile: (gid: number) => tiles[gid & 0xff], reader: { tile: (_l: unknown, c: number) => gids[c] } } as unknown as PaintContext,
    { key: '0,0', column: 0, row: 0, columns: gids.length, rows: 1 }
  )
const meshes = (root: Container) => root.children as unknown as { texture: unknown; geometry: { positions: Float32Array; uvs: Float32Array } | null }[]

test('a square of tiles is one thing on the stage for each sheet, each tile where a sprite of its own would be', () => {
  const [a, b] = [sheetOf(64, 64), sheetOf(32, 32)]
  const tiles = { 1: tileOf(a, 16, 0), 2: tileOf(b, 0, 16) }
  const turns = [0, 0x80000000, 0x40000000, 0x20000000, 0xa0000000, 0x60000000, 0xe0000000]
  const root = paintRow([...turns.flatMap((t) => [1 + t, 2 + t]), 0], tiles, [a, b])
  assert.deepEqual(meshes(root).map((m) => m.texture), [a, b], 'fourteen tiles, two sheets')
  const { positions, uvs } = meshes(root)[0].geometry!
  turns.forEach((turn, i) => {
    const sprite = new Sprite(tiles[1])
    sprite.anchor.set(0.5)
    sprite.position.set(i * 32 + 8, 8)
    const [fh, fv] = [turn & 0x80000000 ? -1 : 1, turn & 0x40000000 ? -1 : 1]
    if (turn & 0x20000000) {
      sprite.rotation = Math.PI / 2
      sprite.scale.set(fv, -fh)
    } else sprite.scale.set(fh, fv)
    sprite.updateLocalTransform()
    ;[[-8, -8], [8, -8], [8, 8], [-8, 8]].forEach(([x, y], corner) => {
      const at = sprite.localTransform.apply({ x, y })
      const n = i * 8 + corner * 2
      assert.ok(Math.abs(positions[n] - at.x) < 1e-4 && Math.abs(positions[n + 1] - at.y) < 1e-4, `turn ${turn.toString(16)}, corner ${corner}`)
    })
  })
  assert.deepEqual([...uvs.slice(0, 8)], [0.25, 0, 0.5, 0, 0.5, 0.25, 0.25, 0.25])
  const kept = meshes(root)[0]
  let freed = false
  ;(kept.geometry as unknown as { on(e: string, f: () => void): void }).on('destroy', () => (freed = true))
  root.destroy({ children: true })
  assert.equal(freed, true, 'its corners leave the graphics card with it')
  assert.equal(a.destroyed, false, 'the sheet stays')
})

test('tiles taller than the grid keep the order they overlap in', () => {
  const [a, b] = [sheetOf(64, 64), sheetOf(32, 32)]
  const root = paintRow([1, 1, 2, 1], { 1: tileOf(a, 0, 0, 16, 32), 2: tileOf(b, 0, 0) }, [a, b])
  assert.deepEqual(meshes(root).map((m) => m.texture), [a, b, a])
})

test('a token is scaled while the view zooms and drawn again only as it needs to be', () => {
  const colours = new Proxy({}, { get: () => '#445566' })
  const engine = { theme: colours, tweens: { to: nothing, cancel: nothing }, invalidate: nothing, input: { unbind: nothing }, assets: { release: nothing } } as unknown as GameEngine
  const token = { at: { x: 0, y: 0 }, visitor: { sheet: 's', name: 'Bren', image: null, hp: { cur: 3, max: 10 } } } as unknown as MapToken
  const view = new TokenView(engine, token, { base: 40, smallest: 10, label: false, border: '#112233' })
  const medal = view.root.children[0].children[0] as Container
  const frame = medal.children.at(-1) as Graphics
  let drawn = 0
  const clear = frame.clear.bind(frame)
  frame.clear = () => (drawn++, clear())

  view.layout(1)
  assert.equal(drawn, 1)
  view.layout(1)
  view.layout(1.1)
  assert.equal(drawn, 1, 'only scaled')
  assert.ok(Math.abs(medal.scale.x - 1.1) < 1e-9)
  assert.ok(Math.abs(view.worldSize - 40) < 1e-9)
  assert.equal(view.stale(true), false)
  assert.equal(redrawTokens([view], true), false, 'there is still a sharper one to draw')
  assert.equal(drawn, 1)
  assert.equal(redrawTokens([view], false), true)
  assert.equal(drawn, 2)
  assert.equal(medal.scale.x, 1)
  view.layout(1.5)
  assert.equal(view.stale(true), true, 'stretched far enough to show')
  view.setSelected(true)
  view.layout(1.5)
  assert.equal(drawn, 3, 'what it shows changed: drawn at once')
  view.layout(0.01)
  view.redraw()
  view.layout(0.02)
  assert.equal(view.stale(false), false, 'at its smallest it stays as drawn')
  view.destroy()
})

test('tokens are drawn again a few a frame, never all at once', () => {
  const real = globalThis.performance
  let now = 0
  Object.defineProperty(globalThis, 'performance', { value: { now: () => now }, configurable: true, writable: true })
  try {
    const views = Array.from({ length: 5 }, () => {
      let old = true
      return { stale: () => old, redraw: () => ((old = false), void (now += 1)) }
    })
    const left = () => views.filter((v) => v.stale()).length
    assert.equal(redrawTokens(views, false), false)
    assert.equal(left(), 3)
    assert.equal(redrawTokens(views, false), false)
    assert.equal(redrawTokens(views, false), true)
    assert.equal(left(), 0)
  } finally {
    Object.defineProperty(globalThis, 'performance', { value: real, configurable: true, writable: true })
  }
})

const noPictures ={ useAll: async () => new Map(), releaseAll: () => undefined } as unknown as AssetManager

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
