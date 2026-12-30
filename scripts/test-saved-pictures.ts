/**
 * The pictures a map was saved with, brought to the views that draw it (Map Studio, World Studio and Play share this):
 * `npx tsx --tsconfig tsconfig.node.json --test scripts/test-saved-pictures.ts`.
 */
import { stored, walled } from './support/heldMapFixture'
import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { chunkIn, type TileChunk } from '../src/shared/mapLayers/chunk'
import type { SavedChunkPictures } from '../src/shared/mapLayers'

const { HeldMap } = await import('../src/shared/mapLayers')
const { ChunkPictures } = await import('../src/renderer/src/game/map/ChunkPictures')
const { SavedPictures } = await import('../src/renderer/src/game/map/SavedPictures')
const { frameDraws } = await import('../src/renderer/src/game/map/FrameDraws')

const realDocument = (globalThis as { document?: unknown }).document
after(() => Object.assign(globalThis, { document: realDocument }))
Object.assign(globalThis, {
  document: {
    createElement: () => {
      const canvas = { width: 0, height: 0, getContext: () => g }
      const g = { canvas, drawImage: () => undefined }
      return canvas
    }
  }
})

const TILE = { w: 16, h: 16 }
const LOOK = {}
const at = (key: string): TileChunk => chunkIn(key)!

/** Waits until `done`, or fails after a while. */
async function until(done: () => boolean, what: string): Promise<void> {
  const end = Date.now() + 3000
  while (!done()) {
    assert.ok(Date.now() < end, what)
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
}

/** A held map of 6 × 4 chunks whose store has the pictures of all chunks but those in `without`. */
function setup(without: readonly string[] = [], fail = false) {
  const base = stored(walled())
  const versions = Object.fromEntries(Object.keys(base.parts.ground).map((k) => [k, '1']))
  const layersAt = (now: Record<string, string>) => ({ ground: { chunks: Object.keys(now), versions: now } })
  /** What the store's chunks are at, which the window may not know yet. */
  const store = { ...versions }
  const batches: string[][] = []
  const fetch = async (want: Record<string, string[]>): Promise<SavedChunkPictures> => {
    batches.push(want.ground)
    if (fail) throw new Error('No pictures today')
    return { ground: Object.fromEntries(want.ground.filter((k) => !without.includes(k)).map((k) => [k, { version: store[k], png: k }])) }
  }
  const held = new HeldMap(
    base.outline,
    layersAt(versions),
    async (want) => Object.fromEntries(Object.entries(want).map(([id, keys]) => [id, Object.fromEntries(keys.map((k) => [k, base.parts[id][k]]))])),
    null,
    null,
    fetch
  )
  const pictures = new ChunkPictures({ maxOffscreenPictures: 64, maxOffscreenPictureBytes: Number.POSITIVE_INFINITY })
  const saved = new SavedPictures(held, pictures, async () => ({}) as CanvasImageSource)
  const stop = saved.follow()
  const change = (keys: string[], version: string): void => {
    for (const k of keys) store[k] = version
    held.refresh({ ...held.outline }, layersAt({ ...store }))
  }
  return { held, pictures, saved, stop, batches, store, change }
}

test('a chunk is shown from its saved picture without its tiles, and reading them later is no change', async () => {
  const { held, pictures, saved, stop } = setup()
  assert.ok(saved.expects('ground', '0,0'))
  assert.equal(saved.expects('land', '0,0'), false, 'only tile layers are drawn from pictures')
  saved.ask('ground', at('0,0'), TILE, LOOK)
  await until(() => pictures.covers('ground', '0,0'), 'the picture comes')
  assert.equal(held.holds('ground', '0,0'), false)
  const reads = held.reads('ground', '0,0')
  await held.need([{ space: 'land', column: 0, row: 0, columns: 1, rows: 1 }])
  assert.ok(held.holds('ground', '0,0'))
  assert.equal(held.reads('ground', '0,0'), reads)
  // Drawn with the tilesets as saved, or with what draws them the same.
  assert.equal(pictures.wants('ground', '0,0', reads, { look: LOOK }), false, 'nothing is drawn again')
  assert.equal(pictures.wants('ground', '0,0', reads, {}), true)

  pictures.learn('ground', '0,0', reads, () => new Uint32Array(4))
  assert.equal(pictures.find('ground', '0,0')!.tiles?.length, 4, 'its tiles are known, so painting mends it')
  stop()
})

test('what is on screen comes first, then what is around it, nearest first, and never while the view moves', async () => {
  const { pictures, saved, stop, batches } = setup()
  const mover = {}
  frameDraws.pauseBackground(mover)
  saved.warm('ground', ['1,0', '2,0', '3,0', '4,0', '5,0', '0,1'].map(at), TILE, LOOK)
  saved.ask('ground', at('5,3'), TILE, LOOK)
  await until(() => pictures.covers('ground', '5,3'), 'what is on screen comes though the view moves')
  assert.deepEqual(batches, [['5,3']])
  frameDraws.resumeBackground(mover)
  await until(() => pictures.covers('ground', '0,1'), 'then the rest')
  assert.deepEqual(batches, [['5,3'], ['1,0', '2,0', '3,0', '4,0'], ['5,0', '0,1']])
  stop()
})

test('a chunk with no saved picture is refused: its tiles are waited for, and it is asked for again once the map changes', async () => {
  const { pictures, saved, stop, change } = setup(['0,0'])
  let nudged = 0
  pictures.listenChunk('ground', '0,0', () => nudged++)
  saved.ask('ground', at('0,0'), TILE, LOOK)
  await until(() => saved.refusals === 1, 'it is refused')
  assert.equal(saved.expects('ground', '0,0'), false)
  assert.equal(saved.awaits('ground', '0,0'), true, 'its tiles are still to come')
  saved.tried(0)
  assert.equal(saved.awaits('ground', '0,0'), true, 'a read begun before it was refused did not try them')
  saved.tried(1)
  assert.equal(saved.awaits('ground', '0,0'), false)
  await until(() => nudged > 0, 'whoever shows it is told')
  const before = nudged
  change(['3,3'], '2')
  assert.ok(saved.expects('ground', '0,0'), 'it may have one now')
  await until(() => nudged > before, 'whoever shows it asks again')
  stop()
})

test('a changed chunk keeps its picture until the new one comes, and one the store is ahead on waits for the news', async () => {
  const { pictures, saved, stop, batches, store, change } = setup()
  saved.ask('ground', at('1,1'), TILE, LOOK)
  await until(() => pictures.covers('ground', '1,1'), 'first')
  const first = pictures.find('ground', '1,1')
  // The studios mark what changed, as Play does.
  store['2,2'] = '2'
  saved.ask('ground', at('2,2'), TILE, LOOK)
  await until(() => batches.length === 2, 'asked')
  await new Promise((resolve) => setTimeout(resolve, 60))
  assert.equal(batches.length, 2, 'not asked over and over')
  assert.equal(pictures.find('ground', '2,2'), null, 'a picture of another version is not shown')
  change(['1,1', '2,2'], '2')
  pictures.markStale({ ground: ['1,1'] })
  assert.equal(pictures.find('ground', '1,1')!.canvas, first!.canvas)
  saved.ask('ground', at('1,1'), TILE, LOOK)
  await until(() => pictures.covers('ground', '1,1') && pictures.covers('ground', '2,2'), 'both come')
  assert.notEqual(pictures.find('ground', '1,1')!.canvas, first!.canvas)
  stop()
})

test('when pictures can’t be read, the window is left to draw the chunks itself', async () => {
  const { saved, stop } = setup([], true)
  saved.ask('ground', at('0,0'), TILE, LOOK)
  saved.ask('ground', at('1,0'), TILE, LOOK)
  await until(() => saved.refusals > 0, 'refused')
  assert.equal(saved.expects('ground', '0,0') || saved.expects('ground', '1,0'), false)
  stop()
})
