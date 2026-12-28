import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { MapCell, MapSubdivision } from '../src/shared/game/geography'
import type { MapData, MapLayerData, TileLayerData } from '../src/shared/maps'
import { COLLISION_CHUNK as C } from '../src/shared/mapLayers/chunk'

const { writeJson, streamedObject } = await import('../src/shared/jsonStream')
const { streamedLayer, wholeMapRead, withLayersWhole } = await import('../src/engine/maps/chunkFiles')
const { completeMapLayer, withMapCells } = await import('../src/shared/mapLayers/completeMap')
const { withCells } = await import('../src/shared/game/cells/chunks')
const { storeMade } = await import('../src/shared/mapGen/storedMap')
const { blankMap } = await import('../src/shared/graphTypes')

const text = (value: unknown) => {
  let out = ''
  writeJson(value, (piece) => (out += piece))
  return out
}

test('JSON is written as JSON.stringify writes it', () => {
  const when = new Date(0)
  const values: unknown[] = [
    null,
    -0,
    Number.NaN,
    'a"b\n\u2028',
    [1, undefined, () => 0, Symbol('s'), null],
    { a: 1, skip: undefined, f: () => 0, b: [{ c: when }], d: new Number(2), e: new String('x'), g: true },
    new Uint8Array([1, 2, 3]),
    { toJSON: () => ({ swapped: true }) },
    { '1,0': 'chunk', '0,0': 'order kept' }
  ]
  for (const v of values) assert.equal(text(v), JSON.stringify(v))
  assert.equal(text(undefined), 'null', 'at the top, nothing is written as null (as hashOf writes it)')
  assert.equal(text({ a: streamedObject(['x', 'y', 'z'], (k) => (k === 'y' ? undefined : k)) }), JSON.stringify({ a: { x: 'x', z: 'z' } }))
})

const box = (id: string): MapCell => ({ id, domain: 'land', site: { x: 16, y: 16 }, outline: [{ x: 0, y: 0 }, { x: 32, y: 0 }, { x: 32, y: 32 }, { x: 0, y: 32 }], holes: [] })
const cells = (): MapSubdivision => withCells({ version: 3, parameters: { spacing: 32, chunkWidth: C * 32, chunkHeight: C * 32 }, chunks: {} }, [box('a')])

/** A complete map of 2 × 2 chunks holding tiles, painted collision, cells and what a generator made. */
function stocked(): MapData {
  const made = blankMap(2 * C, 2 * C, 1)
  for (let i = 0; i < 4 * C * C; i++) made.tiles[i] = (i % 7) + 1
  const base = completeMapLayer('M', 2 * C, 2 * C)
  const ground = base.layers[0] as TileLayerData
  const tiles = (gid: number) => Array.from({ length: C * C }, (_, i) => (i % 3 ? gid : 0))
  const paint = Array.from({ length: C * C }, (_, i) => (i % 5 ? 0 : 1))
  const layer: MapLayerData = {
    ...base,
    layers: [{ ...ground, chunks: { '1,1': tiles(4), '0,0': tiles(2) } }],
    collision: { types: ['wall'], chunks: { '1,0': paint } },
    made: storeMade({ map: made, anchors: null, terrains: { '1': 'grass' }, goBetween: true, name: 'Test' } as never)
  }
  return withMapCells({ id: 'm', name: 'M', tile: { w: 32, h: 32 }, tilesets: [], layers: [layer], updatedAt: 0 }, layer.id, cells())
}

test('a layer written a chunk at a time is what JSON.stringify writes of it joined whole', () => {
  const map = stocked()
  const read = wholeMapRead(map)
  const id = map.layers[0].id
  const whole = JSON.stringify(withLayersWhole(read, new Set([id])).layers.find((l) => l.id === id))
  for (const most of [1, 64]) {
    const streamed = streamedLayer(read, id, most)
    assert.equal(text(streamed), whole, `the same JSON, holding ${most} chunk(s) at a time`)
  }
})
