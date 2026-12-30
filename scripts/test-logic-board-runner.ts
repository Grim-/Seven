import './support/viteGlob'
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'

const { createMockLogicServices, evaluateLogicBoard, runLogicBoard } = await import('../src/shared/game/logicBoards/evaluate')
const { board, probed, waits } = await import('./support/logicBoard')

const services = () => createMockLogicServices().services
const read = (node: string) => probed.filter((p) => p.node === node).map((p) => p.value)

beforeEach(() => {
  probed.length = 0
  waits.clear()
})

test('one roll is the same roll for every step reading it', () => {
  const b = board(
    { root: ['logic_root'], roll: ['logic_dice_roll', { 'inline:formula': '1d20' }], a: ['test_probe'], b: ['test_probe'] },
    ['root.exec>a.exec', 'a.next>b.exec', 'roll.total>a.value', 'roll.total>b.value']
  )
  for (let seed = 1; seed <= 200; seed++) evaluateLogicBoard(b, { services: services(), seed })
  assert.deepEqual(read('a'), read('b'))
  assert.ok(new Set(read('a')).size > 10, 'runs roll differently')
})

test('dice wired straight into a number are rolled once too', () => {
  const b = board(
    { root: ['logic_root'], dice: ['logic_dice', { 'inline:value': '1d20' }], a: ['test_probe'], b: ['test_probe'] },
    ['root.exec>a.exec', 'a.next>b.exec', 'dice.value>a.value', 'dice.value>b.value']
  )
  for (let seed = 1; seed <= 60; seed++) evaluateLogicBoard(b, { services: services(), seed })
  assert.ok(read('a').every((v) => typeof v === 'number'))
  assert.deepEqual(read('a'), read('b'))
})

test('every loop turn rolls again, and the roll made before the loop is kept after it', () => {
  const b = board(
    { root: ['logic_root'], roll: ['logic_random_float'], before: ['test_probe'], loop: ['logic_repeat', { 'inline:count': 10 }], a: ['test_probe'], b: ['test_probe'], after: ['test_probe'] },
    [
      'root.exec>before.exec',
      'before.next>loop.exec',
      'loop.loop>a.exec',
      'a.next>b.exec',
      'loop.done>after.exec',
      'roll.value>before.value',
      'roll.value>a.value',
      'roll.value>b.value',
      'roll.value>after.value'
    ]
  )
  evaluateLogicBoard(b, { services: services() })
  assert.equal(new Set(read('a')).size, 10)
  assert.deepEqual(read('a'), read('b'))
  assert.deepEqual(read('before'), read('after'))
})

test('a long loop runs to its end and After All follows', () => {
  const b = board(
    { root: ['logic_root'], loop: ['logic_repeat', { 'inline:count': 64 }], a: ['test_probe'], b: ['test_probe'], after: ['test_probe'] },
    ['root.exec>loop.exec', 'loop.loop>a.exec', 'a.next>b.exec', 'loop.done>after.exec']
  )
  const res = evaluateLogicBoard(b, { services: services() })
  assert.equal(read('b').length, 64)
  assert.equal(read('after').length, 1)
  assert.equal(res.stoppedReason, 'completed')
  assert.deepEqual(res.issues, [])
})

test('a board going round for ever is stopped, says where, and nothing after it runs', () => {
  const b = board(
    { root: ['logic_root'], loop: ['logic_repeat', { 'inline:count': 3 }], a: ['test_probe'], b: ['test_probe'], after: ['test_probe'] },
    ['root.exec>loop.exec', 'loop.loop>a.exec', 'a.next>b.exec', 'b.next>a.exec', 'loop.done>after.exec']
  )
  const res = evaluateLogicBoard(b, { services: services() })
  assert.equal(res.stoppedReason, 'step-limit')
  assert.equal(res.issues.length, 1)
  assert.match(res.issues[0].message, /Stopped at "Probe"/)
  assert.equal(read('after').length, 0)
})

test('Stop Loop ends only the loop it is in', () => {
  const b = board(
    {
      root: ['logic_root'],
      outer: ['logic_repeat', { 'inline:count': 3 }],
      inner: ['logic_repeat', { 'inline:count': 5 }],
      a: ['test_probe'],
      stop: ['test_stop'],
      innerDone: ['test_probe'],
      after: ['test_probe']
    },
    ['root.exec>outer.exec', 'outer.loop>inner.exec', 'inner.loop>a.exec', 'a.next>stop.exec', 'inner.done>innerDone.exec', 'outer.done>after.exec']
  )
  evaluateLogicBoard(b, { services: services() })
  assert.deepEqual([read('a').length, read('innerDone').length, read('after').length], [3, 3, 1])
})

test('a step that waits goes on only when its work is done, and hears when it failed', async () => {
  const b = board(
    { root: ['logic_root'], first: ['test_wait'], a: ['test_probe'], second: ['test_wait'], done: ['test_probe'], failed: ['test_probe'] },
    ['root.exec>first.exec', 'first.done>a.exec', 'a.next>second.exec', 'second.done>done.exec', 'second.failed>failed.exec']
  )
  let finished = false
  waits.set('first', async () => {
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(read('a').length, 0)
    finished = true
  })
  waits.set('second', async () => {
    throw new Error('no')
  })
  await runLogicBoard(b, { services: services() })
  assert.ok(finished)
  assert.deepEqual([read('a').length, read('done').length, read('failed').length], [1, 0, 1])
})

test('the dry run refuses a step that waits', () => {
  waits.set('wait', () => Promise.resolve())
  const b = board({ root: ['logic_root'], wait: ['test_wait'] }, ['root.exec>wait.exec'])
  assert.throws(() => evaluateLogicBoard(b, { services: services() }), /only run live/)
})
