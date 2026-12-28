import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { WorkHandle } from '../src/shared/work/types'
import { COLLISION_CHUNK as C } from '../src/shared/mapLayers/chunk'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-map-undo-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

// Loaded only once SEVEN_HOME points at the temp folder: it reaches the engine, which picks its data folder when loaded.
const { wholeEdit, wholeOf } = await import('./support/storedMaps')

/** A map whole but for when it was last saved, which every save sets. */
const kept = (read: Parameters<typeof wholeOf>[0]) => ({ ...wholeOf(read), updatedAt: 0 })

const paint = (n: number) => Array.from({ length: C * C }, (_, i) => (i === n ? 1 : 0))

/** Work that is never cancelled. */
const work = (): WorkHandle => ({
  id: 'test',
  signal: new AbortController().signal,
  step: () => undefined,
  total: () => undefined,
  phase: () => undefined,
  recount: () => undefined,
  end: () => undefined,
  fail: () => undefined
})

async function setup() {
  const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
  const { maps } = await import('../src/engine/maps/store')
  const { MapUndoRecord } = await import('../src/engine/maps/undoRecord')
  const layer = { ...completeMapLayer('Land', 2 * C, 2 * C), collision: { types: ['wall'], chunks: { '0,0': paint(3), '1,1': paint(5) } } }
  const map = maps.create('Island', { tile: { w: 32, h: 32 }, layers: [layer] })
  return { maps, map, layer, MapUndoRecord }
}

test('a record puts back every chunk a change replaced, adds back what it removed and drops what it added', async () => {
  const { maps, map, layer, MapUndoRecord } = await setup()
  const was = kept(maps.read(map.id)!)
  const record = MapUndoRecord.start(maps.read(map.id)!)
  const save = record.saving((edit) => maps.saveParts(edit), () => maps.read(map.id)!)
  const start = maps.read(map.id)!
  const changed = { ...layer, collision: { ...layer.collision, chunks: { '0,0': paint(9), '1,0': paint(2) } } }
  save(wholeEdit(start, { ...wholeOf(start), layers: [changed] }))
  assert.notDeepEqual(kept(maps.read(map.id)!), was, 'the change is saved')
  await record.restore((edit) => maps.saveParts(edit), 2, work())
  assert.deepEqual(kept(maps.read(map.id)!), was, 'the map is as it was')
  record.drop()
  maps.remove(map.id)
})

test('a record keeps only the chunks a change touched, as they were before it', async () => {
  const { maps, map, layer, MapUndoRecord } = await setup()
  const record = MapUndoRecord.start(maps.read(map.id)!)
  const save = record.saving((edit) => maps.saveParts(edit), () => maps.read(map.id)!)
  const start = maps.read(map.id)!
  // Read now: a read gives a chunk as it is stored when asked for.
  const first = start.part(layer.id, '0,0')
  save(wholeEdit(start, { ...wholeOf(start), layers: [{ ...layer, collision: { ...layer.collision, chunks: { '0,0': paint(9), '1,1': paint(5) } } }] }))
  const next = maps.read(map.id)!
  save(wholeEdit(next, { ...wholeOf(next), layers: [{ ...layer, collision: { ...layer.collision, chunks: { '0,0': paint(11), '1,1': paint(5) } } }] }))
  const parts = record.parts({ [layer.id]: ['0,0', '1,1'] })[layer.id]
  assert.deepEqual(Object.keys(parts), ['0,0'], 'only the chunk changed is kept')
  assert.deepEqual(parts['0,0'], first,'it is kept as it was before the first edit')
  record.drop()
  assert.equal(MapUndoRecord.find(record.id), null, 'a dropped record is gone')
  maps.remove(map.id)
})

test('a record restored through another keeps what the restore replaced, so it can be put on again', async () => {
  const { maps, map, layer, MapUndoRecord } = await setup()
  const record = MapUndoRecord.start(maps.read(map.id)!)
  const start = maps.read(map.id)!
  record.saving((edit) => maps.saveParts(edit), () => maps.read(map.id)!)(
    wholeEdit(start, { ...wholeOf(start), layers: [{ ...layer, collision: { ...layer.collision, chunks: { '0,0': paint(9), '1,1': paint(5) } } }] })
  )
  const after = kept(maps.read(map.id)!)
  const redo = MapUndoRecord.start(maps.read(map.id)!)
  await record.restore(redo.saving((edit) => maps.saveParts(edit), () => maps.read(map.id)!), 4, work())
  record.drop()
  await redo.restore((edit) => maps.saveParts(edit), 4, work())
  assert.deepEqual(kept(maps.read(map.id)!), after, 'putting it on again gives the changed map')
  redo.drop()
  maps.remove(map.id)
})

test('a record id that is not one is refused', async () => {
  const { MapUndoRecord } = await setup()
  assert.throws(() => MapUndoRecord.find('../outside'), /not a change record/)
})
