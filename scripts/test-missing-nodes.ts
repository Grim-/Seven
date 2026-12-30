import './support/viteGlob'
import { after, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-missing-nodes-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

await import('../src/shared/game/defs')
const { cleanStoryboard, collectStoryboardVariables, describeStoryboardForAgent, isLogicBoard, isMissingNode, STORY_NODE_CATALOG, storyNodeOutputPorts } = await import('../src/shared/game/storyboards')
const { boardNodeRegistry } = await import('../src/shared/extensions/nodes/registry')
const { collectStoryboardRefs, swapStoryboardRefs } = await import('../src/engine/portability/kindPackers')
const { worlds } = await import('../src/engine/worlds/store')
const { saves } = await import('../src/engine/worlds/saves')
const { storyboards } = await import('../src/engine/worlds/storyboards')
const { startRun } = await import('../src/engine/storyboards/runner')

type Board = import('../src/shared/game/storyboards').Storyboard

const world = worlds.create('Vale').id
saves.create(world, 'Run', false)
const now = () => saves.currentOrNull(world)!

/** Settings that share names with Seven's own but not their shapes. */
const settings = { text: { en: 'Hi' }, lines: 'two', props: 7, rules: 'none', choices: 3, strength: 5, note: 'Meet {{friend}}', nested: { list: [1, { deep: true }] } }
const keep = (varName: string) => ({ varName, varOp: 'set', varValue: 'yes' })
const boardOf = (more: object = {}) => ({
  id: 'gate',
  title: 'Gate',
  worldId: world,
  boardKind: 'storyboard',
  trigger: { on: 'manual' },
  nodes: [
    { id: 'odd', kind: 'mod_oracle', title: 'Ask the Oracle', x: 10, y: 20, exposedFields: ['strength'], data: settings },
    { id: 'yes', kind: 'set_var', title: 'Yes', x: 300, y: 20, data: keep('after') },
    { id: 'omen', kind: 'set_var', title: 'Omen', x: 300, y: 200, data: keep('omen') }
  ],
  edges: [
    { id: 'e1', fromNodeId: 'odd', fromPort: 'next', toNodeId: 'yes' },
    { id: 'e2', fromNodeId: 'odd', fromPort: 'omen', toNodeId: 'omen' }
  ],
  ...more
})
const oracle = { id: 'mod_oracle', label: 'Oracle', graphScope: 'storyboard', inputs: [], outputs: [{ id: 'next', label: 'Next' }, { id: 'omen', label: 'Omen' }], defaultData: {} }
const odd = (b: Board) => b.nodes.find((n) => n.id === 'odd')!

beforeEach(() => void saves.write({ ...now(), flags: {} }))
after(() => fs.rmSync(home, { recursive: true, force: true }))

test('a node nothing registers keeps its type, settings and wires, however often its board is saved and loaded', () => {
  for (const boardKind of ['storyboard', 'logic']) {
    let b = storyboards.save(world, boardOf({ boardKind }))
    for (let i = 0; i < 3; i++) b = storyboards.save(world, storyboards.get(world, b.id))
    const n = odd(storyboards.get(world, b.id)!)
    assert.deepEqual([n.kind, n.title, n.x, n.y, n.exposedFields], ['mod_oracle', 'Ask the Oracle', 10, 20, ['strength']], boardKind)
    assert.deepEqual(n.data, settings, boardKind)
    assert.deepEqual(b.edges.map((e) => [e.fromPort, e.toNodeId]), [['next', 'yes'], ['omen', 'omen']], boardKind)
  }
})

test('a Module’s node keeps its settings while it is on, and works again once it is back', () => {
  const b = storyboards.save(world, boardOf())
  assert.ok(isMissingNode('mod_oracle'))
  const remove = boardNodeRegistry.register(oracle as never, 'some-module')
  assert.ok(!isMissingNode('mod_oracle'))
  const back = storyboards.save(world, storyboards.get(world, b.id))
  assert.deepEqual(odd(back).data, settings)
  assert.deepEqual(storyNodeOutputPorts(odd(back)).map((p) => p.id), ['next', 'omen'])
  remove()
  assert.deepEqual(odd(storyboards.get(world, b.id)!).data, settings)
})

test('every Storyboard node of Seven’s own loads as the type it was', () => {
  for (const entry of STORY_NODE_CATALOG) {
    const b = cleanStoryboard({ id: 'one', title: 'One', nodes: [{ id: 'n', kind: entry.kind, title: '', x: 0, y: 0, data: entry.defaultData() }], edges: [] }, '')!
    assert.equal(b.nodes[0].kind, entry.kind)
    assert.equal(b.nodes[0].title, entry.label)
  }
})

test('a missing node shows its wires, and whatever reads the board copes with settings of any shape', () => {
  const b = cleanStoryboard(boardOf(), world)!
  assert.deepEqual(storyNodeOutputPorts(odd(b), b.edges).map((p) => p.id), ['next', 'omen'])
  const said = describeStoryboardForAgent(b)
  assert.match(said, /Ask the Oracle\*\* `\[MISSING mod_oracle\]`/)
  assert.match(said, /\{\{friend\}\}/)
  assert.deepEqual(collectStoryboardVariables(b).find((v) => v.name === 'friend')?.readers.map((r) => r.nodeId), ['odd'])
  collectStoryboardRefs(b, [] as never, new Set())
  assert.deepEqual(odd(swapStoryboardRefs(b, (id: string) => id)).data, settings)
  const { boardKind: _none, ...old } = b
  assert.equal(isLogicBoard({ ...old, nodes: [odd(b)] }), false, 'an old board is not taken for a Logic Board because of it')
})

test('a Storyboard goes on past a missing node, by Next', async () => {
  await startRun({ world, board: cleanStoryboard(boardOf(), world)!, caller: {} as never })
  assert.equal(now().flags.after, 'yes')
  assert.equal(now().flags.omen, undefined)
})
