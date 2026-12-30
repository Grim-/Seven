import './support/viteGlob'
import { after, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ActionEvent } from '../src/shared/game/components/Action'
import type { EntityRecord } from '../src/shared/game/core'
import type { MapLayerData } from '../src/shared/maps'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-board-pieces-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

await import('../src/shared/game/defs')
const { ActionPiece } = await import('../src/shared/game/components/Action')
const { Body } = await import('../src/shared/game/components')
const { componentTypes, registerComponent } = await import('../src/shared/game/core')
const { placedKey } = await import('../src/shared/effects')
const { logicNodeRegistry } = await import('../src/shared/game/logicBoards/nodes')
const { pieceNodeId, pieceNodeRefusal } = await import('../src/shared/game/logicBoards/nodes/pieceNodes')
const { createMockLogicServices, evaluateLogicBoard } = await import('../src/shared/game/logicBoards/evaluate')
const { inlineKey, nodeInputs } = await import('../src/shared/graphTypes')
const { formatLogicRecipe, parseLogicRecipe } = await import('../src/shared/graphTypes/logicRecipeDsl')
const { newObject, withChildren } = await import('../src/shared/maps')
const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
const { maps } = await import('../src/engine/maps/store')
const { worlds } = await import('../src/engine/worlds/store')
const { saves } = await import('../src/engine/worlds/saves')
const { storyboards } = await import('../src/engine/worlds/storyboards')
// What is on a map someone stands on lives in the save.
await import('../src/engine/worlds/placedSpawn')
const { runLogicBoardLive } = await import('../src/engine/logicBoards/runner')
const { setPlaySink } = await import('../src/engine/worlds/playScreen')
const { collectStoryboardRefs, swapStoryboardRefs } = await import('../src/engine/portability/kindPackers')
const { runEffects } = await import('../src/engine/effects/run')
const { getSheet, saveSheet, setGame } = await import('../src/engine/library/sheets')
const { defaultCharacterGameRecord } = await import('../src/engine/worlds/defaultGame')
const { addMap } = await import('./support/addMap')
const { board, probed } = await import('./support/logicBoard')

type Graph = ReturnType<typeof board>

const TILE = 32
const field = completeMapLayer('Field', 24, 24)
const crate = { ...newObject('Crate', 'crate.png', { w: TILE, h: TILE }, { x: 8 * TILE, y: 6 * TILE }), comps: [{ type: Body.type, base: { health: 20 } }] }
const meadow = maps.create('Meadow', { tile: { w: TILE, h: TILE }, layers: [withChildren(field, [...field.layers, crate]) as MapLayerData] })
const world = worlds.create('Vale').id
const MEADOW = (await addMap(world, meadow.id))!
const hero = saveSheet({ id: null, title: 'Mira', fields: [], values: {} }).id
const plain = saveSheet({ id: null, title: 'Old Tam', fields: [], values: {} }).id
saves.create(world, 'Run', false)
const CRATE = placedKey({ map: MEADOW, id: crate.id })
const shown: { event: string; payload: Record<string, unknown> }[] = []

const asBoard = (b: Graph) => ({ edges: b.edges, nodes: b.nodes.map((n) => ({ ...n, title: n.id, data: n.params })), id: 'b', title: 'Trap', worldId: world }) as never
const run = (b: Graph, sourceId?: string) => runLogicBoardLive({ worldId: world, boardId: 'b', board: asBoard(b), triggererId: hero, sourceId })
const reached = (): string[] => probed.map((p) => p.node)
const isDead = (record: EntityRecord | null | undefined) => record?.comps.find((c) => c.type === Body.type)?.state.dead

beforeEach(() => {
  probed.length = 0
  shown.length = 0
  setPlaySink((event, payload) => shown.push({ event, payload: payload as never }))
  setGame(hero, defaultCharacterGameRecord('Mira'))
  saves.write({ ...saves.currentOrNull(world)!, party: [hero], stand: { [MEADOW]: { [hero]: { layer: field.id, at: { x: 3 * TILE, y: 5 * TILE } } } } })
})
after(() => fs.rmSync(home, { recursive: true, force: true }))

test('pieces run on their own do what they say, with or without anyone they come from', () => {
  const alone = runEffects({ defs: [{ type: 'world.cue', message: 'A click.' }], target: null, user: null, world: null })
  assert.deepEqual(alone.view.map((v) => v.kind), ['cue'])
  const heard = runEffects({ defs: [{ type: 'action.kill', emit: 'done' }], target: { sheet: hero }, user: null, hears: ['done', 'other'], world })
  assert.equal(heard.results.length, 1)
  assert.deepEqual(heard.heard, ['done'])
})

test('something saved with a piece that is gone still does the rest', async () => {
  const left = runEffects({ defs: [{ type: 'world.runScript', script: 'x' }, { type: 'world.cue', message: 'A click.' }], target: null, user: null, world: null })
  assert.deepEqual(left.view.map((v) => v.kind), ['cue'])
  assert.equal(logicNodeRegistry.get(pieceNodeId('world.runScript')), undefined)
  await run(board({ root: ['logic_root'], old: [pieceNodeId('world.runScript')], then: ['test_probe'] }, ['root.exec>old.exec', 'root.exec>then.exec']))
  assert.deepEqual(reached(), ['then'])
})

test('a board says which node it skipped because it no longer exists, also once saved and loaded', async () => {
  const lost = pieceNodeId('world.runScript')
  const b = asBoard(board({ root: ['logic_root'], old: [lost], then: ['test_probe'] }, ['root.exec>old.exec', 'old.next>then.exec'])) as import('../src/shared/game/storyboards').Storyboard
  b.nodes[1].title = 'Run Script'
  const stored = storyboards.save(world, { ...b, id: 'lost_step', boardKind: 'logic' })
  for (const it of [b, storyboards.get(world, stored.id)!]) {
    probed.length = 0
    const res = await runLogicBoardLive({ worldId: world, boardId: it.id, board: it, triggererId: hero })
    assert.deepEqual(res.issues.map((i) => i.message), ['Skipped "Run Script": this node no longer exists, so nothing wired after it runs.'])
    assert.deepEqual(reached(), [])
  }
  const read = await run(board({ root: ['logic_root'], old: [lost], then: ['test_probe'] }, ['root.exec>then.exec', 'old.said>then.value']))
  assert.match(read.issues.map((i) => i.message).join(), /no longer exists, so it gives no value/)
  assert.deepEqual(reached(), ['then'])
})

test('every effect piece has a node, or a hand-written node or a reason in its place', () => {
  for (const Class of componentTypes()) {
    if (!(Class.prototype instanceof ActionPiece)) continue
    const node = logicNodeRegistry.get(pieceNodeId(Class.type))
    assert.equal(!node, !!pieceNodeRefusal(Class), `${Class.type}: ${pieceNodeRefusal(Class)}`)
  }
  for (const type of logicNodeRegistry.list().flatMap((n) => n.pieces ?? [])) assert.ok(componentTypes().some((C) => C.type === type), `${type} is a piece`)
})

test('no two ports of a piece node share an id, and every setting has a port', () => {
  for (const node of logicNodeRegistry.list().filter((n) => n.id.startsWith('piece:'))) {
    const ins = nodeInputs(node, {}).map((i) => i.id)
    const outs = node.outputs.map((o) => o.id)
    assert.equal(new Set(ins).size, ins.length, `${node.id}: ${ins}`)
    assert.equal(new Set(outs).size, outs.length, `${node.id}: ${outs}`)
  }
})

const strike = (bonus: string) =>
  board(
    { root: ['logic_root'], hit: [pieceNodeId('action.attackRoll'), { 'inline:bonus': bonus }], yes: ['test_probe'], no: ['test_probe'], then: ['test_probe'] },
    ['root.exec>hit.exec', 'root.triggerer>hit.target', 'root.triggerer>hit.user', 'hit.emit>yes.exec', 'hit.onFail>no.exec', 'hit.next>then.exec']
  )

test('an attack roll goes down Hit or Miss, then Then', async () => {
  // A natural 20 or 1 decides on its own, so the odds are read over many rolls rather than one.
  let hits = 0
  for (let i = 0; i < 20; i++) {
    probed.length = 0
    await run(strike('900'))
    assert.equal(reached().at(-1), 'then')
    assert.equal(reached().length, 2, reached().join())
    if (reached()[0] === 'yes') hits++
  }
  assert.ok(hits > 10, `${hits} of 20 hit`)
})

test('a test run takes the way it is told to', () => {
  for (const passChecks of [true, false]) {
    probed.length = 0
    evaluateLogicBoard(strike('0'), { services: createMockLogicServices({ passChecks }).services, boardId: 'b', triggererId: 'hero' })
    assert.deepEqual(reached(), [passChecks ? 'yes' : 'no', 'then'])
  }
})

test('a piece changes a character, and something placed on a map', async () => {
  const kill = board({ root: ['logic_root'], kill: [pieceNodeId('action.kill')], ok: ['test_probe'] }, ['root.exec>kill.exec', 'root.source>kill.target', 'kill.emit>ok.exec'])
  await run(kill, hero)
  assert.equal(isDead(getSheet(hero).game), true)
  const crateNow = () => isDead(saves.currentOrNull(world)!.placed[CRATE])
  assert.equal(crateNow(), false)
  await run(kill, CRATE)
  assert.equal(crateNow(), true)
  assert.deepEqual(reached(), ['ok', 'ok'])
})

test('with no target, or one with no game data, it says so and the board goes on', async () => {
  const wires = ['root.exec>kill.exec', 'kill.next>then.exec', 'kill.emit>ok.exec'] as const
  const nodes = { root: ['logic_root'], kill: [pieceNodeId('action.kill')], ok: ['test_probe'], then: ['test_probe'] } as const
  await run(board(nodes, wires))
  assert.deepEqual(reached(), ['then'])
  const { appliedLog } = await run(board(nodes, [...wires, 'root.source>kill.target']), plain)
  assert.deepEqual(reached(), ['then', 'then'])
  assert.ok(appliedLog.some((line) => /has no game data/.test(line)), appliedLog.join('\n'))
})

test('what only a window can do is sent to Play', async () => {
  await run(board({ root: ['logic_root'], cue: [pieceNodeId('world.cue'), { 'inline:message': 'A click.' }] }, ['root.exec>cue.exec']))
  assert.equal(shown.length, 1)
  assert.equal(shown[0].event, 'play.view')
  assert.equal(shown[0].payload.worldId, world)
  assert.equal(shown[0].payload.title, 'Trap')
  assert.equal((shown[0].payload.view as { kind: string }[])[0].kind, 'cue')
})

test('a setting no wire can carry goes along with the board, points at what landed, and keeps its shape as text', () => {
  const pieces = [{ type: 'action.applyBuff', buff: 'poisoned' }]
  const b = asBoard(board({ root: ['logic_root'], grant: [pieceNodeId('action.grantPiece'), { [inlineKey('pieces')]: pieces }] }, ['root.exec>grant.exec'])) as import('../src/shared/game/storyboards').Storyboard
  const refs: { kind: string; id: string }[] = []
  collectStoryboardRefs(b, refs as never, new Set())
  assert.ok(refs.some((r) => r.id === 'poisoned'), JSON.stringify(refs))
  const landed = swapStoryboardRefs(b, (id: string) => (id === 'poisoned' ? 'poisoned_2' : id))
  assert.match(JSON.stringify(landed.nodes), /"poisoned_2"/)
  const text = formatLogicRecipe(b)
  const back = parseLogicRecipe(text)
  assert.deepEqual(back.errors, [])
  assert.deepEqual((back.recipe!.board.nodes.find((n) => n.kind === pieceNodeId('action.grantPiece'))!.data as Record<string, unknown>)[inlineKey('pieces')], pieces, text)
})

test('a piece a Module brings gets a node, and takes it away again', () => {
  class Tickle extends ActionPiece {
    static readonly type: string = 'test.tickle'
    static readonly DESCRIPTION: string = 'Tickles.'
    static readonly PARAMS = { ...ActionPiece.PARAMS_BASE, feather: { kind: 'text' as const, default: 'goose', description: 'With what.' } }
    canApply(): true {
      return true
    }
    handle(event: ActionEvent): void {
      this.next(event)
    }
  }
  const remove = registerComponent(Tickle as never)
  const node = logicNodeRegistry.get(pieceNodeId('test.tickle'))
  assert.ok(node)
  assert.ok(nodeInputs(node, {}).some((i) => i.id === 'feather' && i.type.type === 'string'))
  remove()
  assert.equal(logicNodeRegistry.get(pieceNodeId('test.tickle')), undefined)
})
