import './support/viteGlob'
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'

const { createMockLogicServices, evaluateLogicBoard } = await import('../src/shared/game/logicBoards/evaluate')
const { logicNodeRegistry } = await import('../src/shared/game/logicBoards/nodes')
const { CheckNodeDef } = await import('../src/shared/game/logicBoards/nodes/kinds/CheckNodeDef')
const { board, probed } = await import('./support/logicBoard')

type Mock = Parameters<typeof createMockLogicServices>[0]
type Nodes = Parameters<typeof board>[0]
type Wires = Parameters<typeof board>[1]

const ran = (node: string) => probed.filter((p) => p.node === node).length
const run = (nodes: Nodes, wires: Wires, mock: Mock = {}, seed = 1) =>
  evaluateLogicBoard(board({ root: ['logic_root'], yes: ['test_probe'], no: ['test_probe'], ...nodes }, wires), {
    services: createMockLogicServices(mock).services,
    seed,
    boardId: 'b',
    triggererId: 'hero'
  })

beforeEach(() => void (probed.length = 0))

test('every check has a way in, two paths out and its answer as a Bool', () => {
  const checks = logicNodeRegistry.list().filter((d) => d instanceof CheckNodeDef)
  assert.ok(checks.length >= 8)
  for (const def of checks) {
    const { answer, paths } = def as unknown as { answer: string; paths: readonly string[] }
    const type = (id: string) => def.outputs.find((o) => o.id === id)?.type.type
    assert.ok(def.inputs.some((i) => i.type.type === 'trigger'), def.id)
    assert.deepEqual(paths.map(type), ['trigger', 'trigger'], def.id)
    assert.equal(type(answer), 'bool', def.id)
  }
})

test('Chance goes down one path, about as often as it says', () => {
  for (let seed = 1; seed <= 1000; seed++) run({ c: ['logic_chance', { 'inline:percent': 30 }] }, ['root.exec>c.exec', 'c.yes>yes.exec', 'c.no>no.exec'], {}, seed)
  assert.equal(ran('yes') + ran('no'), 1000)
  assert.ok(ran('yes') > 230 && ran('yes') < 370, String(ran('yes')))
})

test('a saved board reading Chance through a Branch still works', () => {
  const wires: Wires = ['root.exec>b.exec', 'c.hit>b.condition', 'b.true>yes.exec', 'b.false>no.exec']
  run({ c: ['logic_chance', { 'inline:percent': 100 }], b: ['logic_branch'] }, wires)
  assert.deepEqual([ran('yes'), ran('no')], [1, 0])
})

test('Dice Check passes when its total reaches the number, and gives that same total on', () => {
  const nodes: Nodes = { d: ['logic_dice_check', { 'inline:formula': '1d20', 'inline:target': 11, 'inline:bonus': 2 }] }
  const wires: Wires = ['root.exec>d.exec', 'd.pass>yes.exec', 'd.fail>no.exec', 'd.total>yes.value', 'd.total>no.value']
  for (let seed = 1; seed <= 300; seed++) run(nodes, wires, {}, seed)
  const totals = (node: string) => probed.filter((p) => p.node === node).map((p) => p.value as number)
  assert.ok(totals('yes').length > 100 && totals('no').length > 60)
  assert.ok(totals('yes').every((t) => t >= 11 && t <= 22))
  assert.ok(totals('no').every((t) => t >= 3 && t < 11))
})

test('the Test Bench can send dice and chances down either path', () => {
  const nodes: Nodes = { d: ['logic_dice_check'], c: ['logic_chance'] }
  const wires: Wires = ['root.exec>d.exec', 'root.exec>c.exec', 'd.pass>yes.exec', 'd.fail>no.exec', 'c.yes>yes.exec', 'c.no>no.exec']
  for (let seed = 1; seed <= 20; seed++) run(nodes, wires, { passChecks: true }, seed)
  assert.deepEqual([ran('yes'), ran('no')], [40, 0])
  for (let seed = 1; seed <= 20; seed++) run(nodes, wires, { passChecks: false }, seed)
  assert.deepEqual([ran('yes'), ran('no')], [40, 40])
})

test('Compare and Compare Text split, and text such as the part of day can be compared', () => {
  run({ c: ['logic_compare', { 'inline:a': 3, 'inline:op': '<', 'inline:b': 5 }] }, ['root.exec>c.exec', 'c.yes>yes.exec', 'c.no>no.exec'])
  assert.deepEqual([ran('yes'), ran('no')], [1, 0])
  const day = (op: string, b: string) =>
    run({ t: ['logic_get_world_time'], c: ['logic_compare_text', { 'inline:op': op, 'inline:b': b }] }, ['root.exec>c.exec', 't.dayPhase>c.a', 'c.yes>yes.exec', 'c.no>no.exec'])
  assert.deepEqual(day('is', 'Night').issues, [])
  assert.deepEqual([ran('yes'), ran('no')], [2, 0])
  day('is_not', 'night')
  day('starts_with', 'ni')
  assert.deepEqual([ran('yes'), ran('no')], [3, 1])
  run({ t: ['logic_get_world_time'], c: ['logic_compare_text', { 'inline:b': 'clear' }] }, ['root.exec>c.exec', 't.weather>c.a', 'c.yes>yes.exec', 'c.no>no.exec'])
  assert.equal(ran('yes'), 4)
})

test('Get Flag splits on and off, and knows a flag holding false from one never saved', () => {
  const nodes: Nodes = { f: ['logic_get_flag', { 'inline:key': 'gate' }], e: ['logic_branch'], has: ['test_probe'] }
  const wires: Wires = ['root.exec>f.exec', 'f.on>yes.exec', 'f.off>no.exec', 'root.exec>e.exec', 'f.exists>e.condition', 'e.true>has.exec']
  run(nodes, wires, { flags: { gate: true } })
  assert.deepEqual([ran('yes'), ran('no'), ran('has')], [1, 0, 1])
  run(nodes, wires, { flags: { gate: false } })
  assert.deepEqual([ran('yes'), ran('no'), ran('has')], [1, 1, 2])
  run(nodes, wires)
  assert.deepEqual([ran('yes'), ran('no'), ran('has')], [1, 2, 2])
})

test('Is Set knows an empty property, blank text and an empty Group from a filled one', () => {
  const split: Wires = ['root.exec>s.exec', 's.yes>yes.exec', 's.no>no.exec']
  const answer = (from: Nodes[string] | null, port = 'value') => {
    probed.length = 0
    assert.deepEqual(run({ s: ['logic_is_set'], ...(from ? { from } : {}) }, [...split, ...(from ? [`from.${port}>s.value` as const] : [])]).issues, [])
    return ran('yes') === 1 && ran('no') === 0
  }
  assert.equal(answer(null), false)
  assert.equal(answer(['logic_string', { 'inline:value': '  ' }]), false)
  assert.equal(answer(['logic_string', { 'inline:value': 'x' }]), true)
  assert.equal(answer(['logic_int', { 'inline:value': 0 }]), true)
  assert.equal(answer(['logic_get_party'], 'entities'), true)
})

test('Group Check rolls for each of them and needs as many as it says', () => {
  const passing = (names: string[], needed: string) => {
    probed.length = 0
    const { services } = createMockLogicServices({})
    const b = board(
      { root: ['logic_root'], p: ['logic_get_party'], g: ['logic_group_check', { 'inline:needed': needed }], n: ['logic_count_group'], yes: ['test_probe'], no: ['test_probe'] },
      ['root.exec>g.exec', 'p.entities>g.group', 'g.pass>yes.exec', 'g.fail>no.exec', 'g.passed>n.list', 'n.count>yes.value', 'n.count>no.value']
    )
    const own = { ...services, getParty: () => ({ kind: 'entityList' as const, ids: ['a', 'b', 'c', 'd'] }), skillCheck: (id: string) => ({ passed: names.includes(id), total: 10, summary: id }) }
    assert.deepEqual(evaluateLogicBoard(b, { services: own, boardId: 'b' }).issues, [])
    return [probed[0].node, probed[0].value]
  }
  assert.deepEqual(passing(['a', 'b'], 'half'), ['yes', 2])
  assert.deepEqual(passing(['a'], 'half'), ['no', 1])
  assert.deepEqual(passing(['a'], 'anyone'), ['yes', 1])
  assert.deepEqual(passing(['a', 'b', 'c'], 'everyone'), ['no', 3])
  probed.length = 0
  run({ g: ['logic_group_check', { 'inline:needed': 'everyone' }] }, ['root.exec>g.exec', 'g.pass>yes.exec', 'g.fail>no.exec'])
  assert.deepEqual([ran('yes'), ran('no')], [0, 1], 'nobody there cannot pass')
})

test('two Once nodes left alone are two different ones; given the same key they are one', () => {
  const wires: Wires = ['root.exec>a.exec', 'root.exec>b.exec', 'a.first>yes.exec', 'b.first>yes.exec', 'a.already>no.exec', 'b.already>no.exec']
  run({ a: ['logic_once'], b: ['logic_once'] }, wires)
  assert.deepEqual([ran('yes'), ran('no')], [2, 0])
  run({ a: ['logic_once', { 'inline:key': 'k' }], b: ['logic_once', { 'inline:key': 'k' }] }, wires)
  assert.deepEqual([ran('yes'), ran('no')], [3, 1])
})

test('Cooldown waits for its minutes on the world clock', () => {
  let minutes = 100
  const mock = createMockLogicServices({ minutes: () => minutes })
  const b = board(
    { root: ['logic_root'], cd: ['logic_cooldown', { 'inline:minutes': 60 }], yes: ['test_probe'], no: ['test_probe'] },
    ['root.exec>cd.exec', 'cd.ready>yes.exec', 'cd.cooling>no.exec', 'cd.left>no.value']
  )
  const visit = (at: number) => {
    minutes = at
    evaluateLogicBoard(b, { services: mock.services, boardId: 'b' })
    return [ran('yes'), ran('no')]
  }
  assert.deepEqual(visit(100), [1, 0])
  assert.deepEqual(visit(130), [1, 1])
  assert.equal(probed.at(-1)?.value, 30)
  assert.deepEqual(visit(160), [2, 1])
  assert.deepEqual(visit(161), [2, 2])
})
