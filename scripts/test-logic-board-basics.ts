import './support/viteGlob'
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import * as lucide from 'lucide-react'

const { createMockLogicServices, evaluateLogicBoard } = await import('../src/shared/game/logicBoards/evaluate')
const { logicNodePlacementIssue, logicNodeRegistry } = await import('../src/shared/game/logicBoards/nodes')
const { nodeOutputs } = await import('../src/shared/graphTypes')
const { formatLogicRecipe, parseLogicRecipe } = await import('../src/shared/graphTypes/logicRecipeDsl')
const { board, probed } = await import('./support/logicBoard')

const { drawFromBag, weightedIndex } = await import('../src/shared/random')

type Mock = Parameters<typeof createMockLogicServices>[0]

const ran = (node: string) => probed.filter((p) => p.node === node).length
const values = (node: string) => probed.filter((p) => p.node === node).map((p) => p.value)
const PROBES = { a: ['test_probe'], b: ['test_probe'], c: ['test_probe'], d: ['test_probe'] } as const

function setUp(nodes: Parameters<typeof board>[0], wires: Parameters<typeof board>[1], world: Mock = {}) {
  const mock = createMockLogicServices(world)
  const b = board({ root: ['logic_root'], ...PROBES, ...nodes }, wires)
  return { mock, run: (seed = 1) => evaluateLogicBoard(b, { services: mock.services, seed, boardId: 'b', triggererId: 'hero' }) }
}

beforeEach(() => void (probed.length = 0))

test('every node is listed under a known group and has an icon that exists', () => {
  for (const def of logicNodeRegistry.list()) {
    if (def.id.startsWith('test_')) continue
    assert.equal(logicNodePlacementIssue(def), null)
    assert.ok(def.icon && def.icon in lucide, `${def.id}: ${def.icon}`)
  }
})

test('a weighted pick never lands on nothing, or on what weighs nothing', () => {
  const nearlyOne = () => 1 - Number.EPSILON / 2
  assert.equal(weightedIndex([0.1, 0.2, 0.3, 0], nearlyOne), 2)
  assert.equal(weightedIndex([0, 5], () => 0), 1)
  assert.equal(weightedIndex([0, -1]), -1)
  assert.equal(weightedIndex([]), -1)
})

test('a bag gives everything once before filling up again', () => {
  let left: string[] = []
  for (let round = 0; round < 3; round++) {
    const seen = ['x', 'y', 'z'].map(() => {
      const draw = drawFromBag(['x', 'y', 'z'], left)!
      left = draw.left
      return draw.picked
    })
    assert.deepEqual(seen.sort(), ['x', 'y', 'z'])
  }
  assert.equal(drawFromBag([], []), null)
})

test('a list entry nobody offers is an issue on the node, not a guess', () => {
  const { run } = setUp({ c: ['logic_compare', { 'inline:op': 'sideways' }] }, ['root.exec>c.exec', 'c.yes>a.exec', 'c.no>b.exec'])
  assert.match(run().issues[0].message, /sideways/)
})

test('Random Path takes its paths as often as their weights say, added ones too', () => {
  const { run } = setUp(
    { r: ['logic_random_path', { 'inline:a': 6, 'inline:b': 0, $inputs: ['in_x'], 'inline:in_x': 2 }] },
    ['root.exec>r.exec', 'r.path:a>a.exec', 'r.path:b>b.exec', 'r.path:in_x>c.exec']
  )
  for (let seed = 1; seed <= 1000; seed++) run(seed)
  assert.equal(ran('a') + ran('c'), 1000)
  assert.equal(ran('b'), 0)
  assert.ok(ran('a') > 690 && ran('a') < 810, String(ran('a')))
})

test('Switch runs the case it matches, names its paths after them, and Otherwise for the rest', () => {
  const params = { 'inline:a': 'Night', $inputs: ['in_x'], 'inline:in_x': 'dusk' }
  const wires = ['root.exec>s.exec', 't.dayPhase>s.value', 's.path:a>a.exec', 's.path:in_x>b.exec', 's.other>c.exec'] as const
  setUp({ t: ['logic_get_world_time'], s: ['logic_switch', params] }, wires, { passChecks: true }).run()
  setUp({ t: ['logic_get_world_time'], s: ['logic_switch', params] }, wires, { passChecks: false }).run()
  assert.deepEqual([ran('a'), ran('b'), ran('c')], [1, 0, 1])
  assert.deepEqual(nodeOutputs(logicNodeRegistry.get('logic_switch')! as never, params).map((o) => o.label), ['Night', 'Case 2', 'dusk', 'Otherwise'])
})

test('added paths survive being written as recipe text', () => {
  const text = `[meta]\nid = x\nname = "X"\n\n[nodes]\nroot: logic_root "On Trigger"\ns: logic_switch "S" in:a=night $inputs="[\\"in_x\\"]" in:in_x=dusk\n\n[edges]\nroot.exec -> s.exec\n`
  const first = parseLogicRecipe(text).recipe
  assert.ok(first)
  const again = parseLogicRecipe(formatLogicRecipe(first.board)).recipe
  assert.deepEqual((again?.board.nodes[1].data as Record<string, unknown>).$inputs, ['in_x'])
})

test('Shuffle runs every step once before any runs again, over many visits', () => {
  const { run } = setUp({ s: ['logic_shuffle'] }, ['root.exec>s.exec', 's.then>a.exec', 's.then>b.exec', 's.then>c.exec'])
  for (let round = 1; round <= 5; round++) {
    for (let visit = 0; visit < 3; visit++) run(round * 10 + visit)
    assert.deepEqual([ran('a'), ran('b'), ran('c')], [round, round, round])
  }
})

test('Gate lets through only while it is open, and stays as it was left', () => {
  const { run, mock } = setUp(
    { g: ['logic_gate', { 'inline:key': 'g' }] },
    ['root.exec>g.exec', 'root.exec>g.toggle', 'g.next>a.exec', 'g.shut>b.exec']
  )
  run()
  assert.deepEqual([ran('a'), ran('b'), mock.flags.g], [1, 0, false])
  run()
  assert.deepEqual([ran('a'), ran('b'), mock.flags.g], [1, 1, true])
})

test('Repeat While looks again before every step and stops at its most', () => {
  const nodes = { f: ['logic_get_flag', { 'inline:key': 'n' }], c: ['logic_compare', { 'inline:op': '<', 'inline:b': 5 }], w: ['logic_repeat_while'], add: ['logic_add_to_flag', { 'inline:key': 'n' }], d: ['test_probe'] } as const
  const { run, mock } = setUp(nodes, ['root.exec>w.exec', 'f.number>c.a', 'c.result>w.condition', 'w.loop>add.exec', 'add.next>a.exec', 'add.value>a.value', 'w.done>d.exec'])
  run()
  assert.equal(mock.flags.n, 5)
  assert.deepEqual(values('a'), [1, 2, 3, 4, 5])
  assert.equal(ran('d'), 1)

  setUp({ t: ['logic_not'], w: ['logic_repeat_while', { 'inline:most': 7 }] }, ['root.exec>w.exec', 't.result>w.condition', 'w.loop>b.exec', 'w.done>d.exec']).run()
  assert.deepEqual([ran('b'), ran('d')], [7, 2])
})

test('Repeat While on a dice check: the turn sees the very roll that let it in', () => {
  const { run } = setUp(
    { dice: ['logic_dice_check', { 'inline:target': 6 }], w: ['logic_repeat_while'] },
    ['root.exec>w.exec', 'dice.passed>w.condition', 'w.loop>a.exec', 'dice.total>a.value']
  )
  for (let seed = 1; seed <= 100; seed++) run(seed)
  assert.ok(ran('a') > 100)
  assert.ok(values('a').every((v) => (v as number) >= 6))
  assert.ok(new Set(values('a')).size > 8)
})

test('Stop Loop ends the loop, and says so when there is none', () => {
  const { run } = setUp({ r: ['logic_repeat', { 'inline:count': 9 }], s: ['logic_stop_loop'] }, ['root.exec>r.exec', 'r.loop>a.exec', 'a.next>s.exec', 'r.done>b.exec'])
  assert.deepEqual(run().issues, [])
  assert.deepEqual([ran('a'), ran('b')], [1, 1])
  assert.match(setUp({ s: ['logic_stop_loop'] }, ['root.exec>s.exec']).run().issues[0].message, /not inside a loop/)
})

test('groups are counted, filtered, picked from and looked in', () => {
  const world: Mock = { partyIds: ['hero', 'wolf', 'bat'], entities: { hero: { tags: ['human'] }, wolf: { tags: ['beast'] }, bat: { tags: ['beast'] } } }
  const { run } = setUp(
    {
      party: ['logic_get_party'],
      beasts: ['logic_filter_group', { 'inline:tag': 'Beast' }],
      n: ['logic_count_group'],
      pick: ['logic_pick_from_group'],
      rest: ['logic_count_group'],
      inBeasts: ['logic_is_in_group'],
      heroIn: ['logic_is_in_group']
    },
    [
      'party.entities>beasts.list',
      'beasts.with>n.list',
      'root.exec>a.exec',
      'n.count>a.value',
      'beasts.with>pick.list',
      'pick.rest>rest.list',
      'a.next>b.exec',
      'rest.count>b.value',
      'pick.picked>inBeasts.target',
      'beasts.with>inBeasts.list',
      'b.next>inBeasts.exec',
      'inBeasts.yes>c.exec',
      'root.triggerer>heroIn.target',
      'beasts.without>heroIn.list',
      'c.next>heroIn.exec',
      'heroIn.yes>d.exec'
    ],
    world
  )
  for (let seed = 1; seed <= 10; seed++) run(seed)
  assert.deepEqual([...new Set(values('a'))], [2])
  assert.deepEqual([...new Set(values('b'))], [1])
  assert.deepEqual([ran('c'), ran('d')], [10, 10])
})

test('numbers and text: Round, Absolute, In Range, Join Text', () => {
  const { run, mock } = setUp(
    {
      abs: ['logic_absolute', { 'inline:value': -2.4 }],
      up: ['logic_round', { 'inline:way': 'up' }],
      range: ['logic_in_range', { 'inline:min': 3, 'inline:max': 1 }],
      join: ['logic_join_text', { 'inline:between': ' ', 'inline:a': 'Floor', $inputs: ['in_x'], 'inline:in_x': 'done' }],
      set: ['logic_set_flag', { 'inline:key': 't' }]
    },
    ['abs.result>up.value', 'root.exec>a.exec', 'up.result>a.value', 'up.result>range.value', 'a.next>range.exec', 'range.yes>set.exec', 'up.result>join.b', 'join.text>set.value']
  )
  assert.deepEqual(run().issues, [])
  assert.deepEqual(values('a'), [3])
  assert.equal(mock.flags.t, 'Floor 3 done')
})

test('Toggle Flag goes on, off and on again', () => {
  const { run, mock } = setUp({ t: ['logic_toggle_flag', { 'inline:key': 'lever' }] }, ['root.exec>t.exec', 't.on>a.exec', 't.off>b.exec'])
  for (let i = 0; i < 3; i++) assert.deepEqual(run().issues, [])
  assert.deepEqual([ran('a'), ran('b'), mock.flags.lever], [2, 1, true])
})

test('Count To runs Reached once, however far past Goal it goes', () => {
  const { run, mock } = setUp(
    { n: ['logic_count_to', { 'inline:key': 'wolves', 'inline:goal': 5, 'inline:amount': 2 }] },
    ['root.exec>n.exec', 'n.counting>a.exec', 'n.reached>b.exec', 'n.already>c.exec', 'n.count>a.value', 'n.count>b.value']
  )
  for (let i = 0; i < 5; i++) run()
  assert.deepEqual(values('a'), [2, 4])
  assert.deepEqual(values('b'), [6])
  assert.equal(ran('c'), 2)
  assert.equal(mock.flags.wolves, 6)
  mock.flags.wolves = 'many'
  assert.match(run().issues[0].message, /not a number/)
})

test('In Order wants the steps as listed, and starts over at a wrong one', () => {
  const wires: Parameters<typeof board>[1] = ['root.exec>o.exec', 'o.right>a.exec', 'o.finished>b.exec', 'o.wrong>c.exec', 'o.already>d.exec']
  const { mock } = setUp({}, [])
  const step = (name: string) => {
    probed.length = 0
    const b = board({ root: ['logic_root'], ...PROBES, o: ['logic_in_order', { 'inline:order': 'Red, blue,green', 'inline:step': name, 'inline:key': 'p' }] }, wires)
    assert.deepEqual(evaluateLogicBoard(b, { services: mock.services, seed: 1, boardId: 'b', triggererId: 'hero' }).issues, [])
    return probed[0]?.node
  }
  assert.deepEqual(['red', 'green', 'blue', 'red', 'BLUE ', 'green', 'red'].map(step), ['a', 'c', 'c', 'a', 'a', 'b', 'd'])
  const { run } = setUp({ o: ['logic_in_order', {}] }, ['root.exec>o.exec'])
  assert.match(run().issues[0].message, /no Order/)
})

test('Map Range follows its ends, backwards too, and never goes past them', () => {
  const at = (value: number, more: object = {}) => {
    probed.length = 0
    setUp({ m: ['logic_map_range', { 'inline:value': value, 'inline:from': 0, 'inline:to': 10, 'inline:atFrom': 1, 'inline:atTo': 0.5, ...more }] }, ['root.exec>a.exec', 'm.result>a.value']).run()
    return probed[0].value
  }
  assert.deepEqual([-5, 0, 5, 10, 99].map((v) => at(v)), [1, 1, 0.75, 0.5, 0.5])
  assert.equal(at(3, { 'inline:from': 4, 'inline:to': 4 }), 1)
  assert.equal(at(4, { 'inline:from': 4, 'inline:to': 4 }), 0.5)
})

test('Add to Flag counts and refuses a word; Clear Flag forgets', () => {
  const { run, mock } = setUp(
    { add: ['logic_add_to_flag', { 'inline:key': 'n', 'inline:amount': -2 }], word: ['logic_add_to_flag', { 'inline:key': 'w' }], clear: ['logic_clear_flag', { 'inline:key': 'gone' }] },
    ['root.exec>add.exec', 'add.next>word.exec', 'word.next>clear.exec'],
    { flags: { n: 5, w: 'blue', gone: true } }
  )
  const { issues } = run()
  assert.deepEqual(mock.flags, { n: 3, w: 'blue' })
  assert.equal(issues.length, 1)
})
