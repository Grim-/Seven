import './support/viteGlob'
import assert from 'node:assert/strict'
import test from 'node:test'

const { mergeEdits } = await import('../src/shared/mergeEdits')

test('what each side changed is kept, field by field', () => {
  const base: Record<string, unknown> = { name: 'a', cells: { one: 'north', two: 'south' }, layers: [1] }
  const ours = { ...base, cells: { one: 'west', two: 'south' }, layers: [1, 2] }
  const theirs = { ...base, name: 'b', cells: { one: 'north', three: 'east' } }
  assert.deepEqual(mergeEdits(base, ours, theirs), { name: 'b', cells: { one: 'west', three: 'east' }, layers: [1, 2] })
})

test('an untouched value takes the stored one, and a field both changed keeps ours', () => {
  const base = { name: 'a' }
  const theirs = { name: 'b' }
  assert.equal(mergeEdits(base, base, theirs), theirs)
  assert.deepEqual(mergeEdits(base, { name: 'c' }, theirs), { name: 'c' })
})
