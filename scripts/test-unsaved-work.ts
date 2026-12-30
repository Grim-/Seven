import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import {
  discardAndLeave,
  forgetUnsaved,
  holdUnsaved,
  leaveEverything,
  leaveKey,
  leaveWindow,
  saveAndLeave,
  stay,
  useLeaving,
  type UnsavedWork
} from '../src/renderer/src/store/unsaved'

const asked = () => useLeaving.getState().leaving

/** An editor with changes in a window, noting what is done to them. */
function editor(key: string, where: string, saves: boolean | Error = true) {
  const log: string[] = []
  const work: UnsavedWork = {
    name: key,
    where,
    partOf: [{ kind: 'map', id: key }],
    save: async () => {
      log.push('save')
      if (saves instanceof Error) throw saves
      return saves
    },
    discard: () => void log.push('discard')
  }
  holdUnsaved(key, work)
  return log
}

beforeEach(() => {
  stay()
  for (const key of ['a', 'b']) holdUnsaved(key, null)
})

test('leaving asks nothing when nothing there is unsaved', () => {
  editor('a', 'maps')
  let left = 0
  leaveWindow('chat', () => left++)
  leaveKey('b', () => left++)
  assert.equal(left, 2)
  assert.equal(asked(), null)
})

test('Cancel stays with the changes, and leaving again asks again', () => {
  const log = editor('a', 'maps')
  let left = 0
  leaveWindow('maps', () => left++)
  assert.equal(asked()?.works.size, 1)
  stay()
  assert.equal(left, 0)
  assert.deepEqual(log, [])
  leaveWindow('maps', () => left++)
  assert.ok(asked(), 'still unsaved, so it asks')
})

test("Don't save lets the changes go and goes on; one click that changes several places asks once", () => {
  const log = editor('a', 'maps')
  const went: string[] = []
  leaveWindow('maps', () => went.push('view'))
  leaveWindow('maps', () => went.push('entry'))
  discardAndLeave()
  assert.deepEqual(log, ['discard'])
  assert.deepEqual(went, ['view', 'entry'])
  assert.equal(asked(), null)
  leaveWindow('maps', () => went.push('again'))
  assert.equal(went.length, 3, 'nothing is unsaved any more')
})

test('Save saves everything asked about, then goes on', async () => {
  const [a, b] = [editor('a', 'maps'), editor('b', 'worlds')]
  let left = 0
  leaveEverything(() => left++)
  await saveAndLeave()
  assert.deepEqual([a, b], [['save'], ['save']])
  assert.equal(left, 1)
})

test('what could not be saved is not left', async () => {
  let left = 0
  editor('a', 'maps', false)
  leaveWindow('maps', () => left++)
  await saveAndLeave()
  assert.equal(left, 0)
  assert.equal(asked(), null)

  editor('a', 'maps', new Error('disk full'))
  leaveWindow('maps', () => left++)
  await assert.rejects(saveAndLeave(), /disk full/)
  assert.equal(left, 0)
  assert.equal(asked(), null)
})

test('deleting something takes its changes with it, unasked', () => {
  const log = editor('a', 'maps')
  forgetUnsaved('map', 'a')
  let left = 0
  leaveWindow('maps', () => left++)
  assert.deepEqual(log, ['discard'])
  assert.equal(left, 1)
})
