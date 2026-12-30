import './support/viteGlob'
import test from 'node:test'
import assert from 'node:assert/strict'
import { COLLISION_CHUNK, chunkKey, chunkKeysOver, chunkSlot, tilesInView, type TileChunk } from '../src/shared/mapLayers/chunk'
import { mapResidencyBudget, orderAreasByDistance, orderChunksByDistance, viewportChunkCenter } from '../src/shared/mapLayers/chunkPriority'
import { FULL_TILE_PIXELS, chunkPictureSize } from '../src/shared/mapLayers/detail'
import type { ChunksNotHeld as ChunksNotHeldError, OutlineLayers, SpaceArea } from '../src/shared/mapLayers/heldMap'
import type { MapData, MapLayerData, TileLayerData } from '../src/shared/maps'
import { WorkTracker } from '../src/shared/work'
import { ChunkPictures, type ChunkPicture } from '../src/renderer/src/game/map/ChunkPictures'
import { FrameDraws } from '../src/renderer/src/game/map/FrameDraws'
import { MapLoadTracker } from '../src/renderer/src/components/maps/MapLoadGate'
import type { DrawContext } from '../src/renderer/src/game/map/paint'

const { ChunksNotHeld, HeldMap } = await import('../src/shared/mapLayers')

interface MockCanvas {
  width: number
  height: number
  getContext: () => {
    imageSmoothingEnabled: boolean
    imageSmoothingQuality: string
    scale: () => void
    save: () => void
    translate: () => void
    restore: () => void
    drawImage: () => void
  }
}

const chunkAt = (cx: number, cy: number): TileChunk => ({ key: chunkKey(cx, cy), column: cx * 128, row: cy * 128, columns: 128, rows: 128 })

/** Draws a chunk's picture to its end, and gives what is kept of it. */
function bakeWhole(pictures: ChunkPictures, layer: string, chunk: TileChunk, tile: { w: number; h: number }, draw: DrawContext): ChunkPicture | null {
  const bake = pictures.bake(layer, chunk, tile, 1, draw, () => true, () => true)
  while (bake());
  return pictures.find(layer, chunk.key)
}

const fakeCanvas = (width = 128, height = 128): HTMLCanvasElement => {
  const canvas = { width, height, getContext: () => g }
  const g = {
    canvas,
    imageSmoothingEnabled: false,
    imageSmoothingQuality: 'medium',
    scale: () => {},
    save: () => {},
    translate: () => {},
    restore: () => {},
    setTransform: () => {},
    beginPath: () => {},
    rect: () => {},
    clip: () => {},
    clearRect: () => {},
    drawImage: () => {}
  }
  return canvas as unknown as HTMLCanvasElement
}

const fakeDraw = (): DrawContext => ({
  tilesets: [],
  tile: { w: 32, h: 32 },
  image: () => undefined,
  reader: {} as DrawContext['reader']
})

async function withMockDocument<T>(run: (created: MockCanvas[]) => Promise<T> | T): Promise<T> {
  const prev = (globalThis as { document?: unknown }).document
  const created: MockCanvas[] = []
  ;(globalThis as { document?: unknown }).document = {
    createElement: () => {
      const c = fakeCanvas() as unknown as MockCanvas
      created.push(c)
      return c
    }
  }
  try {
    return await run(created)
  } finally {
    ;(globalThis as { document?: unknown }).document = prev
  }
}

function makeTestMap(
  cols: number,
  rows: number,
  tileOffset = { x: 0, y: 0 },
  withCells = false
): { outline: MapData; layers: OutlineLayers; store: Record<string, Record<string, unknown>> } {
  const keys: string[] = []
  const tileStore: Record<string, number[]> = {}
  const mapStore: Record<string, Record<string, unknown>> = {}
  const tileVersions: Record<string, string> = {}
  const mapVersions: Record<string, string> = {}

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const k = chunkKey(c, r)
      keys.push(k)
      const arr = new Array<number>(COLLISION_CHUNK * COLLISION_CHUNK).fill(0)
      arr[chunkSlot(c * COLLISION_CHUNK, r * COLLISION_CHUNK)] = 1
      tileStore[k] = arr
      tileVersions[k] = 'v1'
      if (withCells) {
        mapStore[k] = { cells: { cells: [{ id: `cell-${k}`, site: { x: 16, y: 16 }, polygon: [[0, 0], [32, 0], [32, 32]], land: true }] } }
        mapVersions[k] = 'v1'
      }
    }
  }

  const tileLayer: TileLayerData = {
    id: 'ground',
    kind: 'tiles',
    name: 'Ground',
    visible: true,
    opacity: 1,
    offset: tileOffset,
    zoom: { min: null, max: null },
    chunks: {}
  }
  const mapLayer: MapLayerData = {
    id: 'space-0',
    kind: 'map',
    name: 'Overworld',
    visible: true,
    opacity: 1,
    offset: { x: 0, y: 0 },
    zoom: { min: null, max: null },
    area: { column: 0, row: 0, columns: cols * COLLISION_CHUNK, rows: rows * COLLISION_CHUNK },
    layers: [tileLayer],
    collision: { types: ['wall'], chunks: {} }
  }
  const outline: MapData = {
    id: 'map-1',
    name: 'Test World',
    tags: [],
    tile: { w: 32, h: 32 },
    tilesets: [],
    layers: [mapLayer],
    updatedAt: 0
  }
  const layers: OutlineLayers = {
    ground: { chunks: keys, versions: tileVersions },
    ...(withCells
      ? { 'space-0': { chunks: keys, versions: mapVersions, cells: { version: 1, seed: 1, spacing: 64, chunks: {} } } }
      : {})
  }
  return {
    outline,
    layers,
    store: { ground: tileStore, ...(withCells ? { 'space-0': mapStore } : {}) }
  }
}

test('orderChunksByDistance ranks a 54-chunk grid strictly outward in rings, excludes held keys, caps budget, and reprioritizes on pan', () => {
  const keys: string[] = []
  for (let r = 0; r < 6; r++) for (let c = 0; c < 9; c++) keys.push(chunkKey(c, r))
  assert.equal(keys.length, 54)

  const exclude = new Set(['1,1', '2,1', '1,2', '2,2'])
  const ordered = orderChunksByDistance(keys, 2, 2, exclude, 20)
  assert.equal(ordered.length, 20)
  for (const k of exclude) assert.equal(ordered.includes(k), false)

  // Every immediate neighbor (ring <= 1 around center (2,2)) appears before distant chunks like (8,5).
  assert.equal(ordered.slice(0, 8).includes('2,0'), true)
  assert.equal(ordered.slice(0, 8).includes('3,2'), true)
  assert.equal(ordered.includes('8,5'), false)

  // Panning viewport center to (7.5, 4.5) immediately promotes (7,4) and its 3×3 neighborhood (including (8,5)) to the front.
  const panned = orderChunksByDistance(keys, 7.5, 4.5, undefined, 9)
  assert.equal(panned[0], '7,4')
  assert.equal(panned.includes('8,5'), true)
  assert.equal(panned.includes('0,0'), false)
})

test('mapResidencyBudget scales smoothly from chunkRing 0..8 and clamps invalid values', () => {
  const MB = 1024 * 1024
  assert.deepEqual(mapResidencyBudget(0), { maxResidentChunks: 16, maxOffscreenPictures: 16, maxOffscreenPictureBytes: 32 * MB, maxPieceBytes: 96 * MB })
  assert.deepEqual(mapResidencyBudget(1), { maxResidentChunks: 64, maxOffscreenPictures: 64, maxOffscreenPictureBytes: 128 * MB, maxPieceBytes: 192 * MB })
  assert.deepEqual(mapResidencyBudget(2), { maxResidentChunks: 96, maxOffscreenPictures: 96, maxOffscreenPictureBytes: 192 * MB, maxPieceBytes: 288 * MB })
  assert.deepEqual(mapResidencyBudget(99), { maxResidentChunks: 256, maxOffscreenPictures: 256, maxOffscreenPictureBytes: 512 * MB, maxPieceBytes: 640 * MB })
  assert.deepEqual(mapResidencyBudget(-5), { maxResidentChunks: 16, maxOffscreenPictures: 16, maxOffscreenPictureBytes: 32 * MB, maxPieceBytes: 96 * MB })
})

test('viewport chunk-key signature deduplication returns identical keys when panning inside the same visible chunks', () => {
  const tile = { w: 32, h: 32 }
  const sig = (x: number, y: number) => chunkKeysOver(tilesInView({ x, y, w: 1200, h: 800 }, tile)).join('|')
  // Moving 320px inside chunk (1, 1) covers the exact same chunk set.
  assert.equal(sig(4096 + 1200, 4096 + 1200), sig(4096 + 1520, 4096 + 1380))
})

test('HeldMap spaceChunkAreas accounts for layer.offset via placedAt', () => {
  // Shift ground tile layer by +1 chunk horizontally (+4096 px = +128 tiles).
  const { outline, layers, store } = makeTestMap(2, 1, { x: 128 * 32, y: 0 })
  const held = new HeldMap(outline, layers, async (want) => {
    const out: Record<string, Record<string, unknown>> = {}
    for (const [id, ks] of Object.entries(want)) {
      out[id] = {}
      for (const k of ks) out[id][k] = store[id][k]
    }
    return out
  })

  const areas = held.spaceChunkAreas('space-0')
  const cols = areas.map((a) => a.column).sort((a, b) => a - b)
  // Includes the shifted offset chunk at column 256 (which raw `spaceChunks` without `placedAt` missed).
  assert.equal(cols.includes(256), true)
  assert.equal(cols.includes(128), true)

  const ordered = orderAreasByDistance(areas, 256 + 64, 64)
  assert.equal(ordered[0].column, 256)
})

test('HeldMap sequential quiet warm-up keeps concurrency <= 1, emits 0 WorkTracker items, and isolates off-screen tile notifications', async () => {
  const { outline, layers, store } = makeTestMap(6, 4, { x: 0, y: 0 }, true)
  const tracker = new WorkTracker({ prefix: 'w-', failed: () => {}, later: () => {} })
  let inFlight = 0
  let maxInFlight = 0

  const held = new HeldMap(
    outline,
    layers,
    async (want) => {
      inFlight++
      maxInFlight = Math.max(maxInFlight, inFlight)
      await new Promise((r) => setTimeout(r, 2))
      inFlight--
      const out: Record<string, Record<string, unknown>> = {}
      for (const [id, ks] of Object.entries(want)) {
        out[id] = {}
        for (const k of ks) out[id][k] = store[id][k]
      }
      return out
    },
    null,
    tracker
  )

  let onScreenEvents = 0
  let mapViewEvents = 0
  held.listenIn('space-0', { column: 0, row: 0, columns: 128, rows: 128 }, () => onScreenEvents++)
  held.listenMap(() => mapViewEvents++)
  const initialMapVersion = held.mapVersion

  // Load 6 off-screen tile-only chunks (skipping `space-0` cells layer) quietly with concurrency 1.
  const offscreenAreas: SpaceArea[] = [
    { space: 'space-0', column: 2 * 128, row: 0, columns: 128, rows: 128 },
    { space: 'space-0', column: 3 * 128, row: 0, columns: 128, rows: 128 },
    { space: 'space-0', column: 4 * 128, row: 0, columns: 128, rows: 128 },
    { space: 'space-0', column: 5 * 128, row: 0, columns: 128, rows: 128 },
    { space: 'space-0', column: 4 * 128, row: 128, columns: 128, rows: 128 },
    { space: 'space-0', column: 5 * 128, row: 128, columns: 128, rows: 128 }
  ]
  await held.need(offscreenAreas, (layerId) => layerId !== 'ground', { quiet: true, concurrency: 1, batchSize: 2 })

  assert.equal(maxInFlight, 1)
  assert.equal(tracker.list().length, 0)
  assert.equal(onScreenEvents, 0)
  assert.equal(mapViewEvents, 0)
  assert.equal(held.mapVersion, initialMapVersion)

  // Now warm `space-0` cell chunks via `ownOnly`: `listenMap` fires and `mapVersion` increments.
  const cellAreas = held.spaceChunkAreas('space-0', held.ownOnly('space-0')).slice(0, 2)
  await held.need(cellAreas, held.ownOnly('space-0'), { quiet: true, concurrency: 1, batchSize: 2 })
  assert.equal(mapViewEvents > 0, true)
  assert.equal(held.mapVersion > initialMapVersion, true)
})

test('ChunkPictures.listenChunk isolates off-screen bakes and map-wide keepOnly evicts Ring 4 (farthest) before Ring 1 (closest)', async () => {
  await withMockDocument(async (created) => {
    const pictures = new ChunkPictures({ maxOffscreenPictures: 3, maxOffscreenPictureBytes: Number.POSITIVE_INFINITY })
    const draw = fakeDraw()
    const tile = { w: 32, h: 32 }

    let onScreenCalls = 0
    let offScreenCalls = 0
    pictures.listenChunk('ground', '0,0', () => onScreenCalls++)
    pictures.listenChunk('ground', '4,3', () => offScreenCalls++)

    const makeChunk = (layer: string, cx: number, cy: number) => bakeWhole(pictures, layer, chunkAt(cx, cy), tile, draw)

    // Protect on-screen chunk (0,0) on two layers and center camera at (0.5, 0.5).
    const center = viewportChunkCenter({ x: 0, y: 0, w: 4096, h: 4096 }, tile)
    pictures.keepOnly('ground', new Set(['0,0']), center)
    pictures.keepOnly('decor', new Set(['0,0']), center)
    const onScreenGround = makeChunk('ground', 0, 0)
    const onScreenDecor = makeChunk('decor', 0, 0)

    await Promise.resolve()
    onScreenCalls = 0
    offScreenCalls = 0

    // Bake outward: Ring 1 -> Ring 2 -> Ring 3 -> Ring 4 (exceeding map-wide offscreen cap of 3 across layers).
    const ring1 = makeChunk('ground', 1, 0)
    const ring1Decor = makeChunk('decor', 0, 1)
    const ring2 = makeChunk('ground', 2, 0)
    assert.equal(makeChunk('ground', 4, 3), null)
    const ring4 = created[created.length - 1]
    assert.ok(onScreenGround && ring1)

    await Promise.resolve()

    // Baking off-screen chunks never woke the on-screen (0,0) listener.
    assert.equal(onScreenCalls, 0)
    assert.equal(offScreenCalls > 0, true)

    // Both in-view chunks stay protected; Ring 1 chunks stay warm; Ring 4 (farthest) was evicted & zeroed!
    assert.equal(pictures.find('ground', '0,0'), onScreenGround)
    assert.equal(pictures.find('decor', '0,0'), onScreenDecor)
    assert.equal(pictures.find('ground', '1,0'), ring1)
    assert.equal(pictures.find('decor', '0,1'), ring1Decor)
    assert.equal(pictures.find('ground', '2,0'), ring2)
    assert.equal(pictures.find('ground', '4,3'), null)
    assert.equal(ring4.width, 0)
    assert.equal(ring4.height, 0)

    // Unmount clear zeroes every remaining canvas.
    pictures.clear()
    assert.equal(pictures.size, 0)
    assert.equal(onScreenGround.canvas.width, 0)
    assert.equal(ring1.canvas.width, 0)
  })
})

test('MapLoadTracker settles strictly on visible terrain + non-tile image assets and never re-opens during background streaming', () => {
  const tracker = new MapLoadTracker(true)
  // Visible tile layer reports 6 visible chunks (not all 54) and 1 visible ImageLayer asset.
  tracker.reportLayer('ground', 0, 6)
  tracker.reportLayer('pic:bg', 0, 1)
  tracker.setAreaReady()
  tracker.setChunksReady()
  assert.equal(tracker.settled, false)

  // All 6 visible terrain chunks finish, but the visible painted battlemap image hasn't settled yet -> curtain stays up.
  tracker.reportLayer('ground', 6, 6)
  assert.equal(tracker.settled, false)

  // Visible image settles -> curtain lifts immediately without waiting for 48 off-screen chunks.
  tracker.reportLayer('pic:bg', 1, 1)
  assert.equal(tracker.settled, true)

  // Background streaming / panning never flips `settled` back to false.
  tracker.reportLayer('ground', 0, 48)
  assert.equal(tracker.settled, true)
})

test('FrameDraws pauses background bakes during viewport motion without stalling on-screen draws', async () => {
  const queue = new FrameDraws()
  const token = {}
  const ran: string[] = []

  queue.pauseBackground(token)
  queue.askBackground({}, () => ran.push('bg'))
  queue.ask({}, () => ran.push('visible'))

  await new Promise((r) => setTimeout(r, 35))
  assert.deepEqual(ran, ['visible'])

  queue.resumeBackground(token)
  await new Promise((r) => setTimeout(r, 35))
  assert.deepEqual(ran, ['visible', 'bg'])
})

test('a chunk picture is drawn a few rows at a time, in order, and kept only once whole and unchanged', async () => {
  await withMockDocument(() => {
    const pictures = new ChunkPictures()
    const draw = fakeDraw()
    const tile = { w: 16, h: 16 }
    const chunk = chunkAt(0, 1)
    const rows: number[] = []
    let readable = true
    const start = () =>
      pictures.bake('ground', chunk, tile, 1, draw, (_g, part) => {
        assert.ok(part.columns * part.rows <= 1024, 'a part is a small share of the chunk')
        for (let r = 0; r < part.rows; r++) rows.push(part.row + r)
        return true
      }, () => readable)

    const dropped = start()
    assert.equal(dropped(), true)
    assert.equal(pictures.find('ground', chunk.key), null, 'nothing shows half drawn')
    readable = false
    assert.equal(dropped(), false)
    assert.equal(pictures.find('ground', chunk.key), null, 'one let go half way is not kept')

    readable = true
    rows.length = 0
    const bake = start()
    while (bake());
    assert.deepEqual(rows, Array.from({ length: 128 }, (_, r) => 128 + r), 'every row once, top to bottom')
    const picture = pictures.find('ground', chunk.key)
    assert.equal(picture?.size, 1024)
    assert.equal(picture?.missing, false)
    // Every zoom a chunk is shown as a picture at is served by the one picture.
    for (let zoom = FULL_TILE_PIXELS / 16 - 0.001; zoom > 0.01; zoom /= 1.3) assert.ok(chunkPictureSize(zoom, tile)! <= picture!.size)
    assert.equal(pictures.wants('ground', chunk.key, 1, draw), false)
    assert.equal(pictures.wants('ground', chunk.key, 2, draw), true)
  })
})

test('an edit to a chunk already pictured draws only round the tiles it changed, and one cut short goes on from there', async () => {
  await withMockDocument(() => {
    const pictures = new ChunkPictures()
    const draw = fakeDraw()
    const tile = { w: 16, h: 16 }
    const chunk = chunkAt(0, 0)
    let now = new Uint32Array(128 * 128).fill(1)
    let parts: TileChunk[] = []
    let readable = true
    const start = (stamp: number) =>
      pictures.bake(
        'ground',
        chunk,
        tile,
        stamp,
        draw,
        (_g, part) => {
          parts.push(part)
          return true
        },
        () => readable,
        { read: () => now.slice(), reach: 1 }
      )
    const whole = start(1)
    while (whole());
    const { canvas } = pictures.find('ground', chunk.key)!

    // One tile: its square, those its picture reaches, and those reaching into them.
    parts = []
    now = now.slice()
    now[50 * 128 + 60] = 2
    assert.equal(start(2)(), false)
    assert.deepEqual(parts.map(({ column, row, columns, rows }) => ({ column, row, columns, rows })), [{ column: 57, row: 47, columns: 7, rows: 7 }])
    assert.equal(pictures.find('ground', chunk.key)?.canvas, canvas, 'the same picture is kept')
    assert.equal(pictures.wants('ground', chunk.key, 2, draw), false)

    // Two places far apart, cut short after the first: the next edit draws the second and its own.
    now = now.slice()
    now[0] = 3
    now[100 * 128 + 100] = 3
    const cut = start(3)
    assert.equal(cut(), true)
    readable = false
    assert.equal(cut(), false)
    readable = true
    parts = []
    now = now.slice()
    now[100 * 128 + 101] = 3
    assert.equal(start(4)(), false)
    assert.equal(parts.length, 1)
    assert.equal(parts[0]!.row, 97)
    assert.equal(pictures.wants('ground', chunk.key, 4, draw), false)
  })
})

test('a stroke inside chunks a layer already has leaves which chunks there are unchanged', async () => {
  const { outline, layers, store } = makeTestMap(2, 1)
  const held = new HeldMap(outline, layers, async (wanted) =>
    Object.fromEntries(Object.entries(wanted).map(([id, keys]) => [id, Object.fromEntries(keys.map((k) => [k, store[id]?.[k] ?? null]))]))
  )
  await held.need([{ space: 'space-0', column: 0, row: 0, columns: 256, rows: 128 }])
  const paint = (column: number, row: number) => {
    const base = held.joined(held.outline)
    const space = base.layers[0] as MapLayerData
    const ground = space.layers[0] as TileLayerData
    const key = chunkKey(Math.floor(column / 128), Math.floor(row / 128))
    const tiles = [...(ground.chunks[key] ?? new Array<number>(128 * 128).fill(0))]
    tiles[chunkSlot(column, row)] = 5
    held.edit(base, { ...base, layers: [{ ...space, area: { ...space.area, rows: 256 }, layers: [{ ...ground, chunks: { ...ground.chunks, [key]: tiles } }] }] })
  }
  const before = held.listRevision
  paint(3, 3)
  paint(4, 3)
  assert.equal(held.listRevision, before)
  assert.ok(held.reads('ground', '0,0') > 0, 'the tiles did change')
  paint(3, 130)
  assert.equal(held.listRevision, before + 1, 'a new chunk does change it')
})

test('off-screen pictures stay within their memory, and none is made that would not be kept', async () => {
  await withMockDocument(() => {
    const draw = fakeDraw()
    const tile = { w: 16, h: 16 }
    const pictures = new ChunkPictures({ maxOffscreenPictures: 100, maxOffscreenPictureBytes: 2 * 1024 * 1024 * 4 })
    pictures.keepOnly('ground', new Set(['0,0']), { col: 0.5, row: 0.5 })
    for (const cx of [0, 1, 3]) bakeWhole(pictures, 'ground', chunkAt(cx, 0), tile, draw)
    assert.equal(pictures.size, 3)
    assert.equal(pictures.keeps('ground', chunkAt(5, 0), tile), false, 'further off than all that is kept')
    assert.equal(pictures.keeps('ground', chunkAt(2, 0), tile), true, 'nearer than one that is kept')
    bakeWhole(pictures, 'ground', chunkAt(2, 0), tile, draw)
    assert.equal(pictures.find('ground', '3,0'), null, 'the furthest makes way')
    assert.ok(pictures.find('ground', '0,0') && pictures.find('ground', '1,0') && pictures.find('ground', '2,0'))
  })
})

test('FrameDraws does a long draw in parts across turns, keeping its place, and drops it when cancelled or failed', () => {
  const queue = new FrameDraws()
  const turn = (queue as unknown as { run: (deadline: IdleDeadline) => void }).run
  const spent = { didTimeout: false, timeRemaining: () => 0 }
  const ran: string[] = []
  let left = 3
  const long = {}
  queue.ask(long, () => {
    ran.push('long')
    return --left > 0
  })
  queue.ask({}, () => {
    ran.push('next')
  })
  turn(spent)
  assert.deepEqual(ran, ['long'], 'one part a turn when there is no time for more')
  turn(spent)
  turn(spent)
  turn(spent)
  assert.deepEqual(ran, ['long', 'long', 'long', 'next'])

  let again = 0
  queue.ask(long, () => {
    again++
    return true
  })
  turn(spent)
  queue.cancel(long)
  turn(spent)
  assert.equal(again, 1)
})

test('a chunk let go and read again unchanged is not counted as changed', async () => {
  const { outline, layers, store } = makeTestMap(2, 1)
  const stamped = Object.fromEntries(Object.entries(layers).map(([id, l]) => [id, { ...l, versions: Object.fromEntries(l.chunks.map((k) => [k, '1'])) }]))
  let asked = 0
  const held = new HeldMap(outline, stamped, async (want) => {
    asked++
    return Object.fromEntries(Object.entries(want).map(([id, keys]) => [id, Object.fromEntries(keys.map((k) => [k, store[id][k]]))]))
  })
  const id = Object.keys(store).find((l) => store[l]['0,0'] !== undefined)!
  const areas: SpaceArea[] = [{ space: 'space-0', column: 0, row: 0, columns: 128, rows: 128 }]
  await held.need(areas)
  const before = held.reads(id, '0,0')
  assert.equal(before, 1)
  held.keep([])
  assert.equal(held.holds(id, '0,0'), false)
  const was = asked
  await held.need(areas)
  assert.ok(asked > was, 'it is read again')
  assert.equal(held.reads(id, '0,0'), before)
})

test('HeldMap recovers cleanly from ChunksNotHeld on un-warmed chunks and releases all held chunks on dropView', async () => {
  const { outline, layers, store } = makeTestMap(3, 1)
  const held = new HeldMap(outline, layers, async (want) => {
    const out: Record<string, Record<string, unknown>> = {}
    for (const [id, ks] of Object.entries(want)) {
      out[id] = {}
      for (const k of ks) out[id][k] = store[id][k]
    }
    return out
  })

  // Hold only chunk (0,0) initially (simulating viewport-first load before ring warm-up reaches (2,0)).
  const view0: SpaceArea = { space: 'space-0', column: 0, row: 0, columns: 128, rows: 128 }
  await held.need([view0])
  held.keepView('studio', [view0])
  assert.equal(held.holds('ground', '0,0'), true)
  assert.equal(held.holds('ground', '2,0'), false)

  // Editing un-held chunk (2,0) throws ChunksNotHeld with exact missing areas.
  const mutateChunk2 = (base: MapData): MapData => {
    const space = base.layers[0] as MapLayerData
    const tl = space.layers[0] as TileLayerData
    const nextChunk = new Array<number>(COLLISION_CHUNK * COLLISION_CHUNK).fill(0)
    nextChunk[0] = 7
    return {
      ...base,
      layers: [{ ...space, layers: [{ ...tl, chunks: { ...tl.chunks, '2,0': nextChunk } }] }]
    }
  }

  let caught: ChunksNotHeldError | null = null
  try {
    const base = held.joined(outline)
    held.plan(base, mutateChunk2(base))
  } catch (err) {
    if (err instanceof ChunksNotHeld) caught = err
    else throw err
  }
  assert.ok(caught)
  assert.equal(caught.areas.length > 0, true)

  // Pinning `caught.areas` and retrying applies cleanly with zero data loss.
  await held.pin('edit-retry', caught.areas)
  try {
    const base = held.joined(outline)
    const planned = held.plan(base, mutateChunk2(base))
    planned.apply()
  } finally {
    held.unpin('edit-retry')
  }
  assert.equal(held.holds('ground', '2,0'), true)

  // Dropping view evicts non-dirty view-held chunks cleanly.
  held.dropView('studio')
  assert.equal(held.holds('ground', '0,0'), false)
})
