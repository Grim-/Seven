import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WORK_KEPT_MS, WorkTracker, type WorkItem } from '../src/shared/work'

/** A tracker on a clock the test moves, with timers it runs by hand, and the failures it routed. */
function tracker() {
  let now = 1000
  const timers: { at: number; run: () => void }[] = []
  const failed: string[] = []
  const work = new WorkTracker({ prefix: 't-', failed: (item) => failed.push(item.label), now: () => now, later: (run, ms) => timers.push({ at: now + ms, run }) })
  const advance = (ms: number) => {
    now += ms
    const due = timers.filter((t) => t.at <= now)
    timers.splice(0, timers.length, ...timers.filter((t) => t.at > now))
    for (const timer of due) timer.run()
  }
  return { work, failed, advance }
}

test('work steps toward its total, says its phase, and ends', () => {
  const { work } = tracker()
  const heard: WorkItem[][] = []
  work.listen((items) => heard.push([...items]))
  const handle = work.start({ label: 'Baking', area: 'maps', unit: 'chunks', total: 4 })
  handle.step()
  handle.step(2)
  handle.phase('Tiles')
  const [item] = work.list()
  assert.equal(item.done, 3)
  assert.equal(item.total, 4)
  assert.equal(item.phase, 'Tiles')
  assert.equal(item.state, 'running')
  handle.end()
  assert.equal(work.list()[0].state, 'done')
  assert.ok(heard.length >= 5)
  handle.step()
  assert.equal(work.list()[0].done, 3, 'ended work no longer changes')
})

test('run ends work that settles and fails work that throws, routing the failure', async () => {
  const { work, failed } = tracker()
  assert.equal(await work.run({ label: 'Saving', area: 'maps' }, () => 7), 7)
  await assert.rejects(work.run({ label: 'Loading', area: 'maps' }, () => { throw new Error('gone') }))
  const [saved, loaded] = work.list()
  assert.equal(saved.state, 'done')
  assert.equal(loaded.state, 'failed')
  assert.equal(loaded.error, 'gone')
  assert.deepEqual(failed, ['Loading'])
})

test('cancelling aborts the signal and calls its own cancel; work that can’t be cancelled isn’t', async () => {
  const { work, failed } = tracker()
  let stopped = false
  const handle = work.start({ label: 'Filling', area: 'maps', cancel: () => (stopped = true) })
  const fixed = work.start({ label: 'Writing', area: 'maps' })
  assert.equal(work.cancel(fixed.id), false)
  assert.equal(work.cancel(handle.id), true)
  assert.ok(handle.signal.aborted)
  assert.ok(stopped)
  handle.end()
  assert.equal(work.list()[0].state, 'cancelled')
  await assert.rejects(work.run({ label: 'Baking', area: 'maps', cancel: () => undefined }, (h) => { work.cancel(h.id); throw new Error('stopped') }))
  assert.equal(work.list()[2].state, 'cancelled')
  assert.deepEqual(failed, [], 'a cancelled run is not a failure')
})

test('finished work stays listed for a while, then goes, and listeners hear it go', () => {
  const { work, advance } = tracker()
  const heard: number[] = []
  work.listen((items) => heard.push(items.length))
  work.start({ label: 'Loading', area: 'maps' }).end()
  advance(WORK_KEPT_MS - 1)
  assert.equal(work.list().length, 1)
  advance(10)
  assert.equal(work.list().length, 0)
  assert.equal(heard.at(-1), 0)
})

test('a finished big job and anything that failed stay until dismissed; a load, a stopped job or one over in a moment go', () => {
  const { work, advance } = tracker()
  const load = work.start({ label: 'Loading', area: 'maps' })
  const bake = work.start({ label: 'Baking', area: 'maps', kept: true })
  const stopped = work.start({ label: 'Importing', area: 'maps', kept: true, cancellable: true })
  const broken = work.start({ label: 'Saving', area: 'maps' })
  work.start({ label: 'Tiny', area: 'maps', kept: true }).end()
  assert.equal(work.dismiss(bake.id), false, 'running work is stopped, not dismissed')
  advance(5000)
  load.end()
  bake.end()
  work.cancel(stopped.id)
  stopped.end()
  broken.fail(new Error('full'))
  advance(WORK_KEPT_MS + 10)
  assert.deepEqual(work.list().map((item) => item.label), ['Baking', 'Saving'])
  const heard: number[] = []
  work.listen((items) => heard.push(items.length))
  assert.equal(work.dismiss(bake.id), true)
  assert.equal(work.dismiss(broken.id), true)
  assert.deepEqual(heard, [1, 0])
})

test('running the same work again replaces what stayed of its last time, and nothing else', () => {
  const { work } = tracker()
  work.start({ label: 'Loading', area: 'maps', subject: 'a' }).fail(new Error('gone'))
  work.start({ label: 'Loading', area: 'maps', subject: 'b' }).fail(new Error('gone'))
  work.start({ label: 'Loading', area: 'maps', subject: 'a' })
  assert.deepEqual(work.list().map((item) => `${item.subject} ${item.state}`), ['b failed', 'a running'])
})

test('work says what it is about and what it makes, for surfaces to open', () => {
  const { work } = tracker()
  work.start({ label: 'Baking', area: 'maps', subject: 'm1', made: { kind: 'map', id: 'm1' } })
  work.start({ label: 'Thinking', area: 'chat' })
  const [baking, thinking] = work.list()
  assert.equal(baking.subject, 'm1')
  assert.deepEqual(baking.made, { kind: 'map', id: 'm1' })
  assert.equal(thinking.made, null, 'work that makes nothing says so')
})
