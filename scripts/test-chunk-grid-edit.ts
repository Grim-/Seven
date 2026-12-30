import './support/viteGlob'
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { COLLISION_CHUNK } from '../src/shared/mapLayers/chunk'

const {
  activeChunkKeys,
  areChunksContiguous,
  canDeleteChunk,
  contiguousChunkNeighbors,
  stampChunkPlan,
  withChunksDeleted
} = await import('../src/shared/mapLayers/chunkGridEdit')
const { completeMapChunks } = await import('../src/shared/mapLayers/storedChunks')
const { completeMapLayer, mapSpace } = await import('../src/shared/mapLayers/completeMap')
const { cleanPicture, pictureZoomFactor } = await import('../src/shared/mapLayers/picture')

describe('contiguous chunk grid editing', () => {
  it('computes 4-connected open neighbor slots around active chunks', () => {
    const neighbors = contiguousChunkNeighbors(['0,0'])
    assert.deepEqual(
      neighbors.map((n) => n.key),
      ['0,-1', '-1,0', '1,0', '0,1']
    )

    const barNeighbors = contiguousChunkNeighbors(['0,0', '1,0'])
    assert.deepEqual(
      barNeighbors.map((n) => n.key),
      ['0,-1', '1,-1', '-1,0', '2,0', '0,1', '1,1']
    )
  })

  it('guards chunk deletion so maps never empty or split into disconnected islands', () => {
    // Single chunk cannot be deleted
    assert.equal(canDeleteChunk(['0,0'], '0,0'), false)
    // Middle bridge of a 3-chunk line cannot be deleted, endpoints can
    const line = ['0,0', '1,0', '2,0']
    assert.equal(canDeleteChunk(line, '1,0'), false)
    assert.equal(canDeleteChunk(line, '0,0'), true)
    assert.equal(canDeleteChunk(line, '2,0'), true)
    // Any corner of a 2x2 square can be deleted
    const square = ['0,0', '1,0', '0,1', '1,1']
    for (const k of square) assert.equal(canDeleteChunk(square, k), true)
    assert.equal(areChunksContiguous(new Set(['0,0', '2,0'])), false)
  })

  it('plans stamp chunk expansion and rejects disconnected drops', () => {
    const existing = ['0,0', '1,0', '0,1', '1,1']
    // Stamp overlapping existing (1,0) and spilling into 2 new eastern chunks (2,0) & (2,1)
    const expand = stampChunkPlan(existing, {
      column: COLLISION_CHUNK * 2 - 20,
      row: 20,
      columns: 100,
      rows: COLLISION_CHUNK + 20
    })
    assert.equal(expand.contiguous, true)
    assert.deepEqual(expand.addedChunks.sort(), ['2,0', '2,1'])
    assert.deepEqual(expand.existingHits.sort(), ['1,0', '1,1'])

    // Stamp sitting directly adjacent to chunk (1,0) inside new chunk (2,0) without overlapping: still 4-connected!
    const adjacent = stampChunkPlan(existing, {
      column: COLLISION_CHUNK * 2,
      row: 10,
      columns: 64,
      rows: 64
    })
    assert.equal(adjacent.contiguous, true)
    assert.deepEqual(adjacent.addedChunks, ['2,0'])

    // Stamp dropped out in chunk (4,0) with an empty gap at (2,0) and (3,0): disconnected!
    const disconnected = stampChunkPlan(existing, {
      column: COLLISION_CHUNK * 4,
      row: 10,
      columns: 64,
      rows: 64
    })
    assert.equal(disconnected.contiguous, false)
    assert.deepEqual(disconnected.addedChunks, ['4,0'])
  })

  it('falls back to area chunks when a new map has no stored chunks yet', () => {
    const keys = activeChunkKeys([], [], { column: 0, row: 0, columns: 256, rows: 128 })
    assert.deepEqual(keys.sort(), ['0,0', '1,0'])
  })

  it('withChunksDeleted removes tile, collision, cell, and made chunks and tightens bounds', () => {
    const baseLayer = completeMapLayer('Ground', 256, 128)
    const tileLayer = baseLayer.layers[0]
    assert.equal(tileLayer.kind, 'tiles')
    tileLayer.chunks = {
      '0,0': new Array(COLLISION_CHUNK * COLLISION_CHUNK).fill(1),
      '1,0': new Array(COLLISION_CHUNK * COLLISION_CHUNK).fill(2)
    }
    baseLayer.collision.chunks = {
      '0,0': new Array(COLLISION_CHUNK * COLLISION_CHUNK).fill(1),
      '1,0': new Array(COLLISION_CHUNK * COLLISION_CHUNK).fill(1)
    }
    baseLayer.cells = {
      version: 1,
      spacing: 16,
      jitter: 0.4,
      seed: 1,
      chunks: {
        '0,0': [],
        '1,0': []
      }
    } as unknown as typeof baseLayer.cells
    const space = mapSpace(
      { id: 'm1', name: 'Test', tile: { w: 32, h: 32 }, tilesets: [], layers: [baseLayer], updatedAt: 0 },
      baseLayer.id
    )

    const after = withChunksDeleted(space, ['1,0'], ['0,0'])
    const own = after.layers[0]
    assert.equal(own.kind, 'map')
    assert.deepEqual(own.area, { column: 0, row: 0, columns: 128, rows: 128 })
    const split = completeMapChunks.split(own as unknown as Record<string, unknown>)
    assert.equal('1,0' in split.chunks, false, 'Deleted chunk must be absent from completeMapChunks.split')
    assert.equal('0,0' in split.chunks, true, 'Remaining chunk must stay intact')
    const tl = own.layers[0]
    assert.equal(tl.kind, 'tiles')
    assert.deepEqual(Object.keys(tl.chunks), ['0,0'])
  })
})

describe('camera-relative map object scaling (zoomScale)', () => {
  it('returns 1 at zoomScale 0 or zoom 1', () => {
    assert.equal(pictureZoomFactor(undefined, 0.2), 1)
    assert.equal(pictureZoomFactor(0, 0.1), 1)
    assert.equal(pictureZoomFactor(0, 4), 1)
    assert.equal(pictureZoomFactor(0.7, 1), 1)
    assert.equal(pictureZoomFactor(-0.5, 1), 1)
  })

  it('grows landmarks when zoomed out (positive zoomScale) so towns stay readable without towering up close', () => {
    // At zoom 0.25 with zoomScale = +0.5, factor = 0.25^(-0.5) = 2x world scale
    assert.ok(Math.abs(pictureZoomFactor(0.5, 0.25) - 2) < 1e-6)
    // At zoom 0.25 with zoomScale = +1.0, factor = 4x (constant screen size)
    assert.ok(Math.abs(pictureZoomFactor(1, 0.25) - 4) < 1e-6)
    // When zoomed in (zoom = 4), positive zoomScale shrinks world factor so landmark stays modest locally
    assert.ok(Math.abs(pictureZoomFactor(0.5, 4) - 0.5) < 1e-6)
  })

  it('shrinks local props faster from space (negative zoomScale) so airships do not look huge zoomed out', () => {
    // At zoom 0.25 with zoomScale = -0.5, factor = 0.25^(0.5) = 0.5x world scale
    assert.ok(Math.abs(pictureZoomFactor(-0.5, 0.25) - 0.5) < 1e-6)
    // Clamps cleanly at extreme zoom values
    assert.equal(pictureZoomFactor(1, 0.001), 16)
    assert.equal(pictureZoomFactor(-1, 0.001), 0.1)
  })

  it('cleanPicture preserves and clamps zoomScale to [-1, 1] and omits 0', () => {
    const base = {
      id: 'p1',
      kind: 'picture' as const,
      name: 'Town',
      image: 'a1',
      at: { x: 0, y: 0 },
      size: { w: 100, h: 100 },
      scale: 1,
      rotation: 0,
      opacity: 1,
      visible: true
    }
    assert.equal(cleanPicture({ ...base, zoomScale: 0 }).zoomScale, undefined)
    assert.equal(cleanPicture({ ...base, zoomScale: 0.65 }).zoomScale, 0.65)
    assert.equal(cleanPicture({ ...base, zoomScale: 3 }).zoomScale, 1)
    assert.equal(cleanPicture({ ...base, zoomScale: -5 }).zoomScale, -1)
  })
})

describe('sections and what fills them', () => {
  it('a fill on a map ending part way through its sections reaches their edges', async () => {
    const { wholeChunksOf } = await import('../src/shared/mapLayers/chunk')
    const { floodTiles } = await import('../src/renderer/src/components/maps/wangAutoTile')
    const area = { column: 0, row: 0, columns: 126, rows: 122 }
    const filled = floodTiles({ chunks: {} }, wholeChunksOf(area), 5, 5, 1, null)
    assert.equal(filled.length, COLLISION_CHUNK * COLLISION_CHUNK)
    assert.deepEqual(activeChunkKeys([], [], wholeChunksOf(area)), activeChunkKeys([], [], area), 'the same sections as the map already had')
    assert.deepEqual(wholeChunksOf({ column: -1, row: 0, columns: 130, rows: 128 }), { column: -128, row: 0, columns: 384, rows: 128 })
  })

  it('a new map is one whole section', async () => {
    const { NEW_MAP_SIDE } = await import('../src/shared/mapLayers/mapSide')
    assert.equal(NEW_MAP_SIDE, COLLISION_CHUNK)
  })
})
