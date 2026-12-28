import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { MapData, WorldMapUse } from '../src/shared/maps'
import { CommandHistory } from '../src/renderer/src/lib/commandHistory'
import { MapEditStep } from '../src/renderer/src/components/maps/studio/MapEditStep'

const EDIT = 'edit'

const map = (name: string, layers: string[] = ['a']): MapData =>
  ({ id: 'm', name, tile: { w: 16, h: 16 }, tilesets: [], layers: layers.map((id) => ({ id })), updatedAt: 0 }) as unknown as MapData
const use = (instance: MapData): WorldMapUse =>
  ({ map: 'm', instance, cellRegions: { c1: 'north' }, stand: {}, entrances: {} }) as unknown as WorldMapUse

const MAP = { map: (m: MapData) => m, withMap: (_m: MapData, next: MapData) => next }
const USE = { map: (u: WorldMapUse) => u.instance, withMap: (u: WorldMapUse, instance: MapData) => ({ ...u, instance }) }

/** A studio's draft with its undo steps, as `useStudioMap` makes them. */
function studio<T extends object>(first: T, lens: { map(v: T): MapData; withMap(v: T, m: MapData): T }) {
  let now = first
  let step: MapEditStep<T> | null = null
  const history = new CommandHistory()
  const begin = (label: string, mergeKey?: string) => {
    step = new MapEditStep<T>(label, { lens, latest: () => now, change: (next) => void (now = next(now)) }, mergeKey)
    history.record(step)
  }
  const live = (edit: (v: T) => T) => {
    now = edit(now)
    step?.saw(now)
  }
  return { history, begin, live, now: () => now, outside: (edit: (v: T) => T) => void (now = edit(now)) }
}

const layerIds = (m: MapData) => m.layers.map((l) => l.id)

test('a name typed letter by letter is one step, and undo brings the old name back', () => {
  const s = studio(map('Isle'), MAP)
  for (const name of ['Isle o', 'Isle of', 'Isle of W']) {
    s.begin('Rename', EDIT)
    s.live((m) => ({ ...m, name }))
  }
  assert.equal(s.history.getSnapshot().undoCount, 1)
  s.history.undo()
  assert.equal(s.now().name, 'Isle')
  s.history.redo()
  assert.equal(s.now().name, 'Isle of W')
})

test('a stroke of many changes is taken back and put on again whole', () => {
  const s = studio(map('Isle'), MAP)
  s.begin('Paint')
  for (const id of ['b', 'c', 'd']) s.live((m) => ({ ...m, layers: [...m.layers, { id } as never] }))
  s.history.undo()
  assert.deepEqual(layerIds(s.now()), ['a'])
  s.history.redo()
  assert.deepEqual(layerIds(s.now()), ['a', 'b', 'c', 'd'])
})

test("undo in a world takes back the map and what the edit changed, and keeps what something else changed since", () => {
  const s = studio(use(map('Isle')), USE)
  s.begin('Paint region')
  s.live((u) => ({ ...u, instance: map('Isle', ['a', 'b']), cellRegions: { ...u.cellRegions, c2: 'south' } }))
  s.outside((u) => ({ ...u, cellRegions: { ...u.cellRegions, c3: 'east' }, stand: { hero: { layer: 'a', at: { x: 1, y: 1 } } } }) as WorldMapUse)
  s.history.undo()
  assert.deepEqual(layerIds(s.now().instance), ['a'])
  assert.deepEqual(s.now().cellRegions, { c1: 'north', c3: 'east' })
  assert.deepEqual(Object.keys(s.now().stand), ['hero'])
  s.history.redo()
  assert.deepEqual(layerIds(s.now().instance), ['a', 'b'])
  assert.deepEqual(s.now().cellRegions, { c1: 'north', c2: 'south', c3: 'east' })
})

test('a step that changed nothing takes nothing back', () => {
  const s = studio(use(map('Isle')), USE)
  s.begin('Delete')
  s.outside((u) => ({ ...u, instance: map('Isle', ['a', 'b']), cellRegions: { c9: 'west' } }) as WorldMapUse)
  s.history.undo()
  assert.deepEqual(layerIds(s.now().instance), ['a', 'b'])
  assert.deepEqual(s.now().cellRegions, { c9: 'west' })
})

test('separate edits are separate steps, undone newest first', () => {
  const s = studio(use(map('Isle')), USE)
  s.begin('Add')
  s.live((u) => ({ ...u, instance: map('Isle', ['a', 'b']) }))
  s.begin('Delete')
  s.live((u) => ({ ...u, instance: map('Isle', ['b']) }))
  s.history.undo()
  assert.deepEqual(layerIds(s.now().instance), ['a', 'b'])
  s.history.undo()
  assert.deepEqual(layerIds(s.now().instance), ['a'])
})
