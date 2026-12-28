import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { countedMap } from './support/countingHost'
import type { WorkItem } from '../src/shared/work'

const { WorkTracker, countOn } = await import('../src/shared/work')
const { HeldMap, HELD_READ_BATCH } = await import('../src/shared/mapLayers')
const { TileFlood } = await import('../src/shared/mapLayers/tileFlood')
const { COLLISION_CHUNK } = await import('../src/shared/mapLayers/chunk')
const { evaluateGraph, MAP_GRAPH_KIND } = await import('../src/shared/graphTypes')

/** A tracker that keeps finished work listed, and the failures it routed. */
function tracker() {
  const routed: string[] = []
  const work = new WorkTracker({ prefix: 't-', failed: (item) => routed.push(item.label), later: () => undefined })
  return { work, routed, only: (): WorkItem => (assert.equal(work.list().length, 1), work.list()[0]) }
}

/** Chunks `"c,r"` for every chunk of an `across` × `down` grid of chunks, each one chunk's tiles. */
const everyChunk = (across: number, down: number): Record<string, number[]> =>
  Object.fromEntries(Array.from({ length: across * down }, (_, i) => [`${i % across},${Math.floor(i / across)}`, Array.from({ length: COLLISION_CHUNK * COLLISION_CHUNK }, () => 1)]))

test('a held map reports the chunks it loads, a batch at a time, and ends', async () => {
  const { work, routed, only } = tracker()
  const { outline, host } = countedMap(COLLISION_CHUNK * 10, COLLISION_CHUNK * 10, everyChunk(10, 10))
  let asks = 0
  const held = new HeldMap(outline, host.layers(), async (want) => (asks++, host.fetch(want)), null, work)
  await held.need([{ space: 'land', column: 0, row: 0, columns: COLLISION_CHUNK * 10, rows: COLLISION_CHUNK * 10 }])
  const item = only()
  assert.equal(item.state, 'done')
  assert.equal(item.unit, 'chunks')
  assert.equal(item.total, 100)
  assert.equal(item.done, 100)
  assert.equal(item.subject, outline.id)
  assert.equal(asks, Math.ceil(100 / HELD_READ_BATCH), 'read a batch at a time')
  assert.deepEqual(routed, [])
  await held.need([{ space: 'land', column: 0, row: 0, columns: 8, rows: 8 }])
  assert.equal(work.list().length, 1, 'nothing to load: no work')
})

test('a held map whose load fails shows it failed and leaves routing it to whoever asked', async () => {
  const { work, routed, only } = tracker()
  const { outline, host } = countedMap(COLLISION_CHUNK * 2, COLLISION_CHUNK * 2, everyChunk(2, 2))
  const held = new HeldMap(outline, host.layers(), async () => Promise.reject(new Error('gone')), null, work)
  await assert.rejects(held.need([{ space: 'land', column: 0, row: 0, columns: 8, rows: 8 }]), /gone/)
  assert.equal(only().state, 'failed')
  assert.deepEqual(routed, [], 'never routed twice')
})

test('a fill reports chunks held of its reach and says on its work where it stopped', async () => {
  const { work, only } = tracker()
  const size = COLLISION_CHUNK * 8
  const open = new Set(['0,0'])
  const loaded = (c: number, r: number) => open.has(`${Math.floor(c / COLLISION_CHUNK)},${Math.floor(r / COLLISION_CHUNK)}`)
  const flood = new TileFlood({ column: 0, row: 0, columns: size, rows: size }, 0, 0, () => true, loaded)
  const stop = await work.run({ label: 'Filling', area: 'maps', unit: 'chunks' }, (handle) => flood.grow(async (keys) => keys.forEach((k) => open.add(k)), 5, handle))
  assert.equal(stop.stopped, true)
  const item = only()
  assert.equal(item.state, 'done')
  assert.equal(item.total, 5)
  assert.equal(item.done, 5)
  assert.match(item.phase ?? '', /Stopped at its reach/)
})

test('a graph run tells how many of its nodes have run, and a count told whole steps its work', async () => {
  const heard: [number, number][] = []
  await evaluateGraph(
    { nodes: [{ id: 'a', kind: 'missing-a', params: {} }, { id: 'b', kind: 'missing-b', params: {} }], edges: [] },
    { get: () => undefined },
    MAP_GRAPH_KIND,
    { width: 4, height: 4, seed: 1 },
    undefined,
    new Map(),
    undefined,
    (ran, of) => heard.push([ran, of])
  )
  assert.deepEqual(heard, [[0, 2], [1, 2], [2, 2]])
  const { work, only } = tracker()
  work.runNow({ label: 'Generating', area: 'maps', unit: 'nodes' }, (handle) => {
    const count = countOn(handle)
    for (const [ran, of] of heard) count(ran, of)
  })
  assert.equal(only().total, 2)
  assert.equal(only().done, 2)
})

test('work run straight through ends or fails, and a routed failure is only shown', () => {
  const { work, routed } = tracker()
  assert.equal(work.runNow({ label: 'Saving', area: 'maps' }, () => 3), 3)
  assert.throws(() => work.runNow({ label: 'Broken', area: 'maps' }, () => { throw new Error('no') }), /no/)
  assert.throws(() => work.runNow({ label: 'Passed on', area: 'maps' }, () => { throw new Error('no') }, true), /no/)
  assert.deepEqual(work.list().map((item) => item.state), ['done', 'failed', 'failed'])
  assert.deepEqual(routed, ['Broken'], 'the routed one is not routed again')
})
