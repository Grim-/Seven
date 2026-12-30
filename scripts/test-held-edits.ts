import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { MapData, MapLayerData, TileLayerData } from '../src/shared/maps'
import { TileWriter, tileAt } from '../src/shared/mapLayers/tileGrid'
import { COLLISION_CHUNK as CHUNK } from '../src/shared/mapLayers/chunk'
import { stored, walled } from './support/heldMapFixture'

const { ChunksNotHeld, outlineEdit } = await import('../src/shared/mapLayers')

const area = (cx: number, cy: number) => ({ space: 'land', column: cx * CHUNK, row: cy * CHUNK, columns: CHUNK, rows: CHUNK })
const groundOf = (map: MapData) => ((map.layers[0] as MapLayerData).layers[0] as TileLayerData)

/** The map with one ground tile changed. */
function painted(map: MapData, column: number, row: number, tile: number): MapData {
  const land = map.layers[0] as MapLayerData
  const ground = groundOf(map)
  const writer = new TileWriter(ground, land.area)
  writer.set(column, row, tile)
  return { ...map, layers: [{ ...land, layers: [writer.done(ground)] }] }
}

test('an edit changes only the chunks it touched, and the outline it keeps has no chunks', async () => {
  const { held, outline } = stored(walled())
  await held.pin('view', [area(0, 0), area(1, 0)])
  const whole = held.joined(outline)
  const next = held.edit(whole, painted(whole, 5, 5, 2))
  assert.deepEqual(groundOf(next).chunks, {}, 'the outline keeps no tiles')
  const edit = held.takeEdit(next)
  assert.deepEqual(Object.keys(edit.parts), ['ground'])
  assert.deepEqual(Object.keys(edit.parts.ground), ['0,0'], 'only the painted chunk is saved')
  assert.equal(tileAt(groundOf(held.joined(next)), 5, 5), 2, 'the draft shows the edit')
})

test('painting a tile leaves the cells and painted collision the same objects, so nothing read from them is read again', async () => {
  const map = walled()
  const land = map.layers[0] as MapLayerData
  const { held, outline } = stored({ ...map, layers: [{ ...land, collision: { types: [], chunks: { '0,0': Array(CHUNK * CHUNK).fill(0) } } }] })
  await held.pin('view', [area(0, 0)])
  const whole = held.joined(outline)
  const after = held.joined(held.edit(whole, painted(whole, 5, 5, 2)))
  assert.notEqual(after, whole)
  assert.equal((after.layers[0] as MapLayerData).collision, (whole.layers[0] as MapLayerData).collision)
  const cleared = { ...after, layers: [{ ...(after.layers[0] as MapLayerData), collision: { types: [], chunks: {} } }] }
  const gone = held.joined(held.edit(after, cleared))
  assert.deepEqual((gone.layers[0] as MapLayerData).collision.chunks, {}, 'collision that did change is not kept')
})

test('an edit that reaches a chunk not loaded says which areas it needs, and changes nothing', async () => {
  const { held, outline } = stored(walled())
  await held.pin('view', [area(0, 0)])
  const whole = held.joined(outline)
  const before = held.changes
  assert.throws(() => held.edit(whole, painted(whole, CHUNK + 8, 5, 2)), (err: unknown) => err instanceof ChunksNotHeld && err.areas.some((a) => a.column === CHUNK))
  assert.equal(held.changes, before)
  assert.deepEqual(held.takeEdit(outline).parts, {}, 'nothing is waiting to be saved')
})

test('a map taken back from before more chunks were loaded (undo) leaves the chunks loaded since as they are', async () => {
  const { held, outline } = stored(walled())
  await held.pin('view', [area(0, 0)])
  const older = held.joined(outline)
  const first = held.edit(older, painted(older, 5, 5, 2))
  await held.pin('more', [area(1, 0)])
  const now = held.joined(first)
  const back = held.edit(now, { ...now, layers: older.layers })
  const edit = held.takeEdit(back)
  assert.deepEqual(Object.keys(edit.parts.ground ?? {}), ['0,0'], 'only the chunk the undo changed')
  assert.notEqual(edit.parts.ground['0,0'], null)
  assert.equal(tileAt(groundOf(held.joined(back)), 5, 5), 1, 'the paint is undone')
  assert.equal(tileAt(groundOf(held.joined(back)), CHUNK + 8, 5), 1, 'the chunk loaded since is still there')
})

test('a planned edit changes nothing until applied; a saved edit is no longer waiting, an edit made since still is', async () => {
  const { held, outline } = stored(walled())
  await held.pin('view', [area(0, 0), area(1, 0)])
  const whole = held.joined(outline)
  const plan = held.plan(whole, painted(whole, 5, 5, 2))
  assert.deepEqual(held.takeEdit(outline).parts, {}, 'planning changes nothing')
  const applied = plan.apply()
  const edit = held.takeEdit(applied)
  assert.deepEqual(Object.keys(edit.parts.ground), ['0,0'])
  const again = held.joined(applied)
  const later = held.edit(again, painted(again, CHUNK + 8, 5, 2))
  held.saved(edit, { ground: { '0,0': '2' } })
  assert.deepEqual(Object.keys(held.takeEdit(later).parts.ground), ['1,0'], 'the chunk edited after the save still waits')
})

test('a painted chunk stays as it is when its own save comes back, and is read again only when something else changed it', async () => {
  const { held, outline, asked, parts } = stored(walled())
  await held.pin('view', [area(0, 0)])
  const whole = held.joined(outline)
  const edited = held.edit(whole, painted(whole, 5, 5, 2))
  held.saved(held.takeEdit(edited), { ground: { '0,0': '2' } })
  const drawn = held.reads('ground', '0,0')
  asked.length = 0
  const storeAt = (version: string) =>
    Object.fromEntries(Object.entries(parts).map(([id, kept]) => [id, { chunks: Object.keys(kept), versions: Object.fromEntries(Object.keys(kept).map((k) => [k, id === 'ground' && k === '0,0' ? version : '1'])) }]))
  const told: number[] = []
  held.listenRefresh((_areas, chunks) => told.push(Object.values(chunks).flat().length))
  held.refresh({ ...edited }, storeAt('2'))
  assert.ok(held.holdsAll([area(0, 0)]), 'nothing is let go')
  assert.equal(held.reads('ground', '0,0'), drawn, 'nothing is drawn again')
  held.refresh({ ...edited }, storeAt('3'))
  assert.deepEqual(told, [0, 1])
  assert.equal(held.holdsAll([area(0, 0)]), false, "someone else's change is read again")
  await held.need([area(0, 0)])
  assert.deepEqual(asked, ['ground|0,0'])
})

test("an edit to a map's outline alone keeps every cell and chunk as stored", () => {
  const { held, outline } = stored(walled())
  const edit = outlineEdit({ map: outline, layers: {} }, { ...outline, name: 'Renamed' })
  assert.equal(edit.map.name, 'Renamed')
  assert.deepEqual(edit.parts, {})
  assert.deepEqual(held.takeEdit(outline).parts, {})
})
