import './support/viteGlob'
import { after, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { MapLayerData } from '../src/shared/maps'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-board-conditions-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

await import('../src/shared/game/defs')
const { Body } = await import('../src/shared/game/components')
const { conditionLeafMetas } = await import('../src/shared/game/rules/conditions')
const { placedKey } = await import('../src/shared/effects')
const { logicNodeRegistry } = await import('../src/shared/game/logicBoards/nodes')
const { conditionNodeId, conditionNodeRefusal } = await import('../src/shared/game/logicBoards/nodes/conditionNodes')
const { createMockLogicServices, evaluateLogicBoard } = await import('../src/shared/game/logicBoards/evaluate')
const { nodeInputs } = await import('../src/shared/graphTypes')
const { newObject, withChildren } = await import('../src/shared/maps')
const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
const { maps } = await import('../src/engine/maps/store')
const { worlds } = await import('../src/engine/worlds/store')
const { saves } = await import('../src/engine/worlds/saves')
const { findClock } = await import('../src/engine/worlds/time')
await import('../src/engine/worlds/placedSpawn')
const { runLogicBoardLive } = await import('../src/engine/logicBoards/runner')
const { saveSheet, setGame } = await import('../src/engine/library/sheets')
const { defaultCharacterGameRecord } = await import('../src/engine/worlds/defaultGame')
const { addMap } = await import('./support/addMap')
const { board, probed } = await import('./support/logicBoard')

const TILE = 32
const field = completeMapLayer('Field', 24, 24)
const crate = { ...newObject('Crate', 'crate.png', { w: TILE, h: TILE }, { x: 8 * TILE, y: 6 * TILE }), comps: [{ type: Body.type, base: { health: 20 } }] }
const meadow = maps.create('Meadow', { tile: { w: TILE, h: TILE }, layers: [withChildren(field, [...field.layers, crate]) as MapLayerData] })
const world = worlds.create('Vale').id
const MEADOW = (await addMap(world, meadow.id))!
const hero = saveSheet({ id: null, title: 'Mira', fields: [], values: {} }).id
setGame(hero, defaultCharacterGameRecord('Mira'))
saves.create(world, 'Run', false)
const CRATE = placedKey({ map: MEADOW, id: crate.id })

const ask = (kind: string, params: Record<string, unknown>, target = true) =>
  board({ root: ['logic_root'], ask: [conditionNodeId(kind), params], yes: ['test_probe'], no: ['test_probe'] }, [
    'root.exec>ask.exec',
    ...(target ? (['root.source>ask.target'] as const) : []),
    'ask.yes>yes.exec',
    'ask.no>no.exec'
  ])

/** Which way it went, and what the run said was wrong. */
async function answer(b: ReturnType<typeof board>, sourceId = hero) {
  probed.length = 0
  const live = { edges: b.edges, nodes: b.nodes.map((n) => ({ ...n, title: n.id, data: n.params })), id: 'b', title: 'Asking', worldId: world }
  const { issues } = await runLogicBoardLive({ worldId: world, boardId: 'b', board: live as never, triggererId: hero, sourceId })
  return { went: probed.map((p) => p.node).join(), issues: issues.map((i) => i.message) }
}

beforeEach(() => {
  saves.write({ ...saves.currentOrNull(world)!, party: [hero], stand: { [MEADOW]: { [hero]: { layer: field.id, at: { x: 3 * TILE, y: 5 * TILE } } } } })
})
after(() => fs.rmSync(home, { recursive: true, force: true }))

test('every condition has a check, or a hand-written node or a reason in its place', () => {
  for (const meta of conditionLeafMetas()) {
    const node = logicNodeRegistry.get(conditionNodeId(meta.kind))
    assert.equal(!node, !!conditionNodeRefusal(meta), `${meta.kind}: ${conditionNodeRefusal(meta)}`)
    if (!node) continue
    const ins = nodeInputs(node, {})
    assert.equal(new Set(ins.map((i) => i.id)).size, ins.length, meta.kind)
    assert.ok(ins.length > 1, `${meta.kind} has something to set`)
  }
  for (const kind of logicNodeRegistry.list().flatMap((n) => n.conditions ?? [])) assert.ok(conditionLeafMetas().some((m) => m.kind === kind), `${kind} is a condition`)
})

test('it asks a character, and something placed on a map; a limit left empty limits nothing', async () => {
  assert.equal((await answer(ask('healthPct', { 'inline:min': 100 }))).went, 'yes')
  assert.equal((await answer(ask('healthPct', { 'inline:max': 50 }))).went, 'no')
  assert.equal((await answer(ask('healthPct', { 'inline:min': 100 }), CRATE)).went, 'yes')
  assert.equal((await answer(ask('presence', { 'inline:presence': 'map' }), CRATE)).went, 'yes')
  assert.equal((await answer(ask('level', { 'inline:min': 40 }))).went, 'no')
})

test('it asks the World the time with nobody wired', async () => {
  const save = saves.currentOrNull(world)!
  assert.ok(findClock(save), 'the save has a clock')
  const at = (hour: number) => saves.write({ ...saves.currentOrNull(world)!, clock: { ...save.clock, time: hour * 3600 } })
  const night = ask('clock', { 'inline:phase': 'night' }, false)
  at(0)
  assert.equal((await answer(night)).went, 'yes')
  at(12)
  assert.equal((await answer(night)).went, 'no')
  assert.equal((await answer(ask('clock', { 'inline:fromHour': 11, 'inline:toHour': 13 }, false))).went, 'yes')
})

test('with no one to ask, or nothing to check, it goes No and says why', async () => {
  const alone = await answer(ask('level', { 'inline:min': 1 }, false))
  assert.equal(alone.went, 'no')
  assert.match(alone.issues.join(), /needs something wired to Target/)
  const empty = await answer(ask('level', {}))
  assert.equal(empty.went, 'no')
  assert.match(empty.issues.join(), /nothing set to check/)
})

const has = (params: Record<string, unknown>) =>
  board({ root: ['logic_root'], ask: ['logic_has_item', params], yes: ['test_probe'], no: ['test_probe'] }, ['root.exec>ask.exec', 'root.source>ask.target', 'ask.yes>yes.exec', 'ask.no>no.exec'])

test('Has Item also finds an item by its tag, and says when it is asked for nothing', async () => {
  assert.equal((await answer(has({ 'inline:tag': 'no_such_tag' }))).went, 'no')
  const nothing = await answer(has({}))
  assert.equal(nothing.went, 'no')
  assert.deepEqual(nothing.issues, ['Has Item has no Item or Tag picked'])
})

test('Has Item asks for as many as How Many says, one when it is left alone', async () => {
  const item = { 'inline:item': 'leather_armour' }
  const giveOne = board({ root: ['logic_root'], give: ['logic_modify_inventory', item] }, ['root.exec>give.exec', 'root.source>give.target'])
  assert.equal((await answer(has(item))).went, 'no')
  for (let i = 0; i < 3; i++) assert.deepEqual((await answer(giveOne)).issues, [])
  assert.equal((await answer(has(item))).went, 'yes')
  assert.equal((await answer(has({ ...item, 'inline:count': 3 }))).went, 'yes')
  assert.equal((await answer(has({ ...item, 'inline:count': 4 }))).went, 'no')
})

test('a test run takes the way it is told to', () => {
  for (const passChecks of [true, false]) {
    probed.length = 0
    evaluateLogicBoard(ask('level', { 'inline:min': 3 }), { services: createMockLogicServices({ passChecks }).services, boardId: 'b', sourceId: 'hero' })
    assert.deepEqual(probed.map((p) => p.node), [passChecks ? 'yes' : 'no'])
  }
})
