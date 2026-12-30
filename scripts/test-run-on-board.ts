import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const { createMockLogicServices, evaluateLogicBoard } = await import('../src/shared/game/logicBoards/evaluate')
const { graphRunView, graphValueText, numberValue } = await import('../src/shared/graphTypes')
const { board } = await import('./support/logicBoard')

type Board = ReturnType<typeof board>

/** A test run of a board, as its editor shows it. */
function shown(b: Board, names: Record<string, string> = {}) {
  const mock = createMockLogicServices()
  const run = evaluateLogicBoard(b, { services: mock.services, log: mock.log, triggererId: 'npc_1' })
  return { run, view: graphRunView(run, b.edges, (id) => id, (id) => names[id] ?? id) }
}

test('only what the run went through is lit', () => {
  const b = board(
    { root: ['logic_root'], if: ['logic_branch', { 'inline:condition': true }], yes: ['test_probe'], no: ['test_probe'], loose: ['test_probe'] },
    ['root.exec>if.exec', 'if.true>yes.exec', 'if.false>no.exec']
  )
  const { view } = shown(b)
  assert.deepEqual([...view.nodes.keys()].sort(), ['if', 'root', 'yes'])
  assert.deepEqual([...view.wires.keys()], ['e0', 'e1'])
})

test('a data wire says what it carried, and what the wire made of it', () => {
  const b = board(
    { root: ['logic_root'], num: ['logic_float', { 'inline:value': 14 }], dice: ['logic_dice', { 'inline:value': '1d20' }], a: ['test_probe'], b: ['test_probe'] },
    ['root.exec>a.exec', 'a.next>b.exec', 'num.value>a.value', 'dice.value>b.value']
  )
  const { view } = shown(b)
  assert.equal(view.wires.get('e2')?.text, '14')
  assert.match(view.wires.get('e3')?.text ?? '', /^1d20 → \d+$/)
  assert.equal(view.nodes.get('num')?.times, 0, 'a node that only gives a value took part without running')
})

test('a loop counts how often it went round', () => {
  const b = board(
    { root: ['logic_root'], loop: ['logic_repeat', { 'inline:count': 5 }], a: ['test_probe'], num: ['logic_float', { 'inline:value': 2 }] },
    ['root.exec>loop.exec', 'loop.loop>a.exec', 'num.value>a.value']
  )
  const { view } = shown(b)
  assert.equal(view.nodes.get('a')?.times, 5)
  assert.deepEqual(view.wires.get('e1'), { times: 5 })
  assert.deepEqual(view.wires.get('e2'), { times: 5, text: '2' })
})

test('people are named', () => {
  const b = board({ root: ['logic_root'], heal: ['logic_heal'] }, ['root.exec>heal.exec', 'root.triggerer>heal.target'])
  const { view } = shown(b, { npc_1: 'Mira' })
  assert.equal(view.wires.get('e1')?.text, 'Mira')
  assert.equal(graphValueText({ kind: 'entityList', ids: ['npc_1', 'x'] }, (id) => (id === 'npc_1' ? 'Mira' : id)), 'Mira, x')
})

test('what a node did through the board is a result of that node, once', () => {
  const b = board(
    { root: ['logic_root'], heal: ['logic_heal'], flag: ['logic_set_flag', { 'inline:key': 'met' }] },
    ['root.exec>heal.exec', 'root.triggerer>heal.target', 'heal.next>flag.exec']
  )
  const { run, view } = shown(b)
  const from = (id: string) => view.lines.filter((l) => l.nodeId === id).map((l) => l.text)
  assert.equal(from('heal').length, 1)
  assert.equal(from('flag').length, 1)
  assert.equal(run.steps.length, new Set(run.steps.map((s) => s.summary)).size, 'nothing is said twice')
})

test('a problem comes first, on its own node', () => {
  const b = board({ root: ['logic_root'], fight: ['logic_start_combat'] }, ['root.exec>fight.exec', 'root.triggerer>fight.target'])
  const { view } = shown(b)
  assert.deepEqual([view.lines[0]?.nodeId, view.lines[0]?.status], ['fight', 'fail'])
  assert.equal(view.nodes.get('fight')?.status, 'fail')
})

test('values read as people say them', () => {
  assert.equal(graphValueText(numberValue('bool', [1])), 'True')
  assert.equal(graphValueText(numberValue('vec2', [12, 8.126])), '12, 8.13')
  assert.equal(graphValueText({ kind: 'string', value: '' }), 'No text')
  assert.equal(graphValueText({ kind: 'ref', refType: 'faction', id: 'wolves' }), 'wolves')
  assert.equal(graphValueText({ kind: 'entity', id: '' }), 'Nobody')
})
