import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { GameDef } from '../src/shared/game/defs'
import type { HeldMap } from '../src/shared/mapLayers'
import { COLLISION_CHUNK as C } from '../src/shared/mapLayers/chunk'
import { COLUMNS, ROWS, stored, walled } from './support/heldMapFixture'

const { catalogData, catalogFrom, defTypes, starterDefs } = await import('../src/shared/game/defs')
const { MapHold } = await import('../src/renderer/src/game/explore/MapHold')
const { mapSpace } = await import('../src/shared/mapLayers/completeMap')

const defs: Record<string, GameDef[]> = Object.fromEntries(defTypes().map((t) => [t.type, starterDefs(t)]))
const cat = catalogFrom(catalogData(defs))

const heldKeys = (held: HeldMap) => {
  let n = 0
  for (const layer of ['land', 'ground']) for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) if (held.holds(layer, `${c},${r}`) && held.holdsAll([{ space: 'land', column: c * C, row: r * C, columns: 1, rows: 1 }])) n++
  return n
}

test('a map in play holds only the chunks on screen and along the walk, and walks round a wall it never held whole', async () => {
  const { held, outline } = stored(walled())
  const hold = new MapHold(held, 'land', () => undefined, (err) => {
    throw err
  })
  await hold.look({ x: 0, y: 0, w: 160, h: 160 })
  const onScreen = heldKeys(held)
  const nav = await hold.walkingNav(mapSpace(outline, 'land'), cat, {}, undefined, null)
  const navOnScreen = nav.grid.heldChunks().sort()
  assert.ok(nav.ready)
  const path = await hold.route(nav, { x: 8, y: 8 }, { x: (COLUMNS - 12) * 16 + 8, y: 8 })
  assert.ok(path, 'a way round through the gap')
  assert.ok(path.some((p) => p.y > (ROWS - 16) * 16), 'it goes through the gap')
  assert.ok(nav.grid.heldChunks().length < (COLUMNS / C) * (ROWS / C), 'the walk holds only the chunks along it')
  hold.endWalk()
  assert.equal(heldKeys(held), onScreen, 'after the walk only the chunks around the screen stay')
  assert.deepEqual(nav.grid.heldChunks().sort(), navOnScreen, 'and the walking grid holds the same')
})

test('when the stored map changes, only the chunks whose saved version changed are let go and read again', async () => {
  const { held, outline, asked, parts } = stored(walled())
  const view = [{ space: 'land', column: 0, row: 0, columns: 2 * C, rows: 2 * C }]
  await held.need(view)
  const before = held.reads('ground', '0,0')
  const other = held.reads('ground', '1,0')
  assert.equal(before, 1)
  asked.length = 0
  const told: { column: number; row: number }[][] = []
  held.listenRefresh((areas) => told.push(areas.map((a) => ({ column: a.column, row: a.row }))))
  const layers = Object.fromEntries(
    Object.entries(parts).map(([id, kept]) => {
      const chunks = Object.keys(kept)
      return [id, { chunks, versions: Object.fromEntries(chunks.map((k) => [k, id === 'ground' && k === '0,0' ? '2' : '1'])) }]
    })
  )
  held.refresh({ ...outline }, layers)
  assert.equal(told.length, 1)
  assert.ok(told[0].length > 0 && told[0].every((a) => a.column === 0 && a.row === 0), 'it tells where the changed chunk is')
  assert.equal(held.holds('ground', '0,0'), false, 'the changed chunk is let go')
  assert.equal(held.holds('ground', '1,0'), true, 'the others stay')
  await held.need(view)
  assert.deepEqual(asked, ['ground|0,0'], 'only the changed chunk is read again')
  assert.equal(held.reads('ground', '0,0'), before + 1)
  assert.equal(held.reads('ground', '1,0'), other)
})

test('a map that grows while it is played: the walk under way carries on, and the new ground is walked onto', async () => {
  const { held, outline, parts } = stored(walled())
  const hold = new MapHold(held, 'land', () => undefined, (err) => {
    throw err
  })
  await hold.look({ x: 0, y: 0, w: 160, h: 160 })
  const nav = await hold.walkingNav(mapSpace(outline, 'land'), cat, {}, undefined, null)
  const far = { x: (COLUMNS - 12) * 16 + 8, y: 8 }
  const before = await hold.route(nav, { x: 8, y: 8 }, far)
  // Land painted left of tile 0,0: one more chunk of open ground.
  parts.ground['-1,0'] = new Array<number>(C * C).fill(1)
  const area = { column: -C, row: 0, columns: COLUMNS + C, rows: ROWS }
  const grown = { ...outline, layers: outline.layers.map((l) => ({ ...l, area })) } as typeof outline
  const info = Object.fromEntries(Object.entries(parts).map(([id, kept]) => [id, { chunks: Object.keys(kept), versions: Object.fromEntries(Object.keys(kept).map((k) => [k, '1'])) }]))
  held.refresh(grown, info)
  const after = await hold.walkingNav(mapSpace(grown, 'land'), cat, {}, undefined, null)
  assert.equal(after, nav, 'the walk under way keeps its grid')
  assert.deepEqual(await hold.route(after, { x: 8, y: 8 }, far), before, 'and its way')
  const left = await hold.route(after, { x: 8, y: 8 }, { x: -100 * 16 + 8, y: 8 })
  assert.ok(left?.some((p) => p.x < -90 * 16), 'the new ground is walked onto')
  hold.endWalk()
})
