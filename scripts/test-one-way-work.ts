import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { ImageProgress } from '../src/shared/types'

const { WorkTracker, countOn, megabytes } = await import('../src/shared/work')
const { imageProgressOn, IMAGE_STEPS } = await import('../src/engine/image/imageProgress')

/** A tracker whose work stays listed. */
const tracker = () => new WorkTracker({ prefix: 't-', failed: () => undefined, later: () => undefined })

const progress = (stage: string, completed: number | null, total: number | null, detail = ''): ImageProgress => ({ stage, detail, completed, total, elapsedMs: 0, previewDataUrl: null })

test('work counts afresh when a stage counts in something else', () => {
  const work = tracker()
  const handle = work.start({ label: 'Installing', area: 'content packs', unit: 'MB', total: 80 })
  handle.step(80)
  handle.recount('files', 12)
  const [item] = work.list()
  assert.equal(item.unit, 'files')
  assert.equal(item.total, 12)
  assert.equal(item.done, 0)
})

test('bytes are counted in megabytes to a tenth', () => {
  assert.equal(megabytes(0), 0)
  assert.equal(megabytes(1024 * 1024), 1)
  assert.equal(megabytes(1.25 * 1024 * 1024), 1.3)
})

test('an image job reports each sd-server stage as its phase, counting its steps afresh, and hands on the picture as it forms', () => {
  const work = tracker()
  const handle = work.start({ label: 'Generating a picture', area: 'pictures', unit: IMAGE_STEPS })
  const previews: (string | null)[] = []
  const heard = imageProgressOn(handle, (url) => previews.push(url))
  heard(progress('sampling', 5, 20))
  let [item] = work.list()
  assert.equal(item.phase, 'Sampling')
  assert.equal(item.done, 5)
  assert.equal(item.total, 20)
  heard({ ...progress('vae_decode', 1, 2, 'tile 1'), previewDataUrl: 'data:image/png;base64,AA' })
  ;[item] = work.list()
  assert.equal(item.phase, 'Decoding the image (tile 1)')
  assert.equal(item.done, 1, 'a new stage counts from none')
  assert.equal(item.total, 2)
  heard(progress('a_new_stage', null, null))
  ;[item] = work.list()
  assert.equal(item.phase, 'a_new_stage', 'a stage it has no words for shows as sd-server names it')
  assert.deepEqual(previews, [null, 'data:image/png;base64,AA', null])
})

test('a resumed count starts from what was done already, and its pace counts from there', () => {
  const work = tracker()
  const handle = work.start({ label: 'Downloading', area: 'downloads', unit: 'MB' })
  handle.recount('MB', 100, 40)
  const count = countOn(handle, 40)
  count(40, 100)
  count(55, 100)
  const [item] = work.list()
  assert.equal(item.done, 55, 'what was on disk is not counted twice')
  assert.equal(item.startedDone, 40)
  assert.equal(item.total, 100)
})
