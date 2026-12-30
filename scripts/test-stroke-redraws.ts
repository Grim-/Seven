import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { MapData, MapLayerData, TileLayerData } from '../src/shared/maps'
import { TileWriter, tileAt } from '../src/shared/mapLayers/tileGrid'
import { COLLISION_CHUNK as CHUNK } from '../src/shared/mapLayers/chunk'
import { sameTree } from '../src/shared/sameValue'
import { stored, walled } from './support/heldMapFixture'

// The little of a page React needs to mount a component that draws nothing.
const page = { nodeType: 9, addEventListener: () => undefined, removeEventListener: () => undefined, activeElement: null }
const root = { nodeType: 1, tagName: 'DIV', nodeName: 'DIV', namespaceURI: 'http://www.w3.org/1999/xhtml', ownerDocument: page, addEventListener: () => undefined, removeEventListener: () => undefined, textContent: '' }
const win = Object.assign(new EventTarget(), { document: page, HTMLIFrameElement: class {} })
Object.assign(globalThis, { window: win, document: page, IS_REACT_ACT_ENVIRONMENT: true })

const { act, createElement } = await import('react')
const { createRoot } = await import('react-dom/client')
const { MAP_LENS, useHeldDraft } = await import('../src/renderer/src/components/maps/useHeldDraft')
const { MapEditStep } = await import('../src/renderer/src/components/maps/studio/MapEditStep')
const { useOwnHistory } = await import('../src/renderer/src/lib/commandHistory')

const groundOf = (map: MapData) => (map.layers[0] as MapLayerData).layers[0] as TileLayerData

function painted(map: MapData, column: number, row: number, tile: number): MapData {
  const land = map.layers[0] as MapLayerData
  const ground = groundOf(map)
  const writer = new TileWriter(ground, land.area)
  writer.set(column, row, tile)
  return { ...map, layers: [{ ...land, layers: [writer.done(ground)] }] }
}

/** An editor on a held map, counting how often it is drawn. */
async function editor() {
  const { held, outline } = stored(walled())
  await held.pin('view', [{ space: 'land', column: 0, row: 0, columns: CHUNK, rows: CHUNK }])
  const seen = { draws: 0 } as { draws: number; draft: ReturnType<typeof useHeldDraft<MapData>>; history: ReturnType<typeof useOwnHistory> }
  function Editor() {
    seen.draws++
    seen.draft = useHeldDraft(outline, held, MAP_LENS, async () => ({ versions: {} }))
    seen.history = useOwnHistory('test')
    return null
  }
  const mounted = createRoot(root as unknown as Element)
  await act(async () => mounted.render(createElement(Editor)))
  const stroke = (column: number, tile: number) =>
    act(async () => {
      seen.history.record({ label: 'Paint', execute: () => undefined, undo: () => undefined })
      seen.draft.stage((map) => painted(map, column, 5, tile))
      seen.draft.commitStaged((map) => painted(map, column, 6, tile))
    })
  return { seen, held, stroke, close: () => act(async () => mounted.unmount()) }
}

test('a brush stroke is kept and waits to be saved without drawing the editor again', async () => {
  const { seen, held, stroke, close } = await editor()
  const before = seen.draws
  await stroke(5, 2)
  await stroke(6, 2)
  assert.equal(seen.draws, before, 'the editor is not drawn again')
  assert.equal(tileAt(groundOf(seen.draft.latest()), 5, 5), 2)
  assert.equal(tileAt(groundOf(seen.draft.latest()), 6, 6), 2)
  assert.equal(seen.history.canUndo, true)
  assert.equal(seen.draft.saving.getState().status, 'unsaved')
  await act(async () => seen.draft.flush())
  assert.equal(seen.draft.saving.getState().status, 'saved')
  assert.equal(held.edited, false, 'the strokes were saved')
  await close()
})

test('an edit made from the draft as drawn (a rename) draws the editor and keeps what was painted since', async () => {
  const { seen, stroke, close } = await editor()
  await stroke(5, 2)
  const before = seen.draws
  assert.equal(tileAt(groundOf(seen.draft.draft), 5, 5), 1, 'the draft is the one drawn before the stroke')
  await act(async () => seen.draft.change({ ...seen.draft.draft, name: 'Renamed' }))
  assert.ok(seen.draws > before)
  assert.equal(seen.draft.draft.name, 'Renamed')
  assert.equal(tileAt(groundOf(seen.draft.latest()), 5, 5), 2, 'the paint stays')
  assert.equal(tileAt(groundOf(seen.draft.draft), 5, 5), 2)
  await close()
})

test('a stroke and a rename after it undo and redo one at a time', async () => {
  const { seen, close } = await editor()
  const step = (label: string) => new MapEditStep<MapData>(label, { lens: MAP_LENS, latest: seen.draft.latest, change: (next) => seen.draft.change(next) })
  const now = () => ({ tile: tileAt(groundOf(seen.draft.latest()), 5, 5), name: seen.draft.latest().name })
  const start = now()
  await act(async () => {
    const paint = step('Paint')
    seen.history.record(paint)
    seen.draft.commitStaged((map) => {
      const next = painted(map, 5, 5, 2)
      paint.saw(next)
      return next
    })
  })
  await act(async () => {
    const rename = step('Rename')
    seen.history.record(rename)
    const next = { ...seen.draft.draft, name: 'Renamed' }
    rename.saw(next)
    seen.draft.change(next)
  })
  assert.deepEqual(now(), { tile: 2, name: 'Renamed' })
  await act(async () => seen.history.undo())
  assert.deepEqual(now(), { tile: 2, name: start.name }, 'undoing the rename keeps the paint')
  await act(async () => seen.history.undo())
  assert.deepEqual(now(), start)
  await act(async () => seen.history.redo())
  assert.deepEqual(now(), { tile: 2, name: start.name })
  await act(async () => seen.history.redo())
  assert.deepEqual(now(), { tile: 2, name: 'Renamed' })
  await close()
})

test('a stroke that changes more than what the chunks hold draws the editor', async () => {
  const { seen, close } = await editor()
  const before = seen.draws
  await act(async () => seen.draft.commitStaged((map) => ({ ...painted(map, 5, 5, 2), name: 'Grown' })))
  assert.ok(seen.draws > before)
  assert.equal(seen.draft.draft.name, 'Grown')
  await close()
})

test('two versions of a value are told apart by any field, and a missing field is an undefined one', () => {
  assert.equal(sameTree({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }), true)
  assert.equal(sameTree({ a: [1, { b: 2 }] }, { a: [1, { b: 3 }] }), false)
  assert.equal(sameTree({ a: 1, b: undefined }, { a: 1 }), true)
  assert.equal(sameTree([], {}), false)
  assert.equal(sameTree({ a: null }, { a: {} }), false)
})
