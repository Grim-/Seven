import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { GameSave } from '../src/shared/game/save'
import './support/viteGlob'

// Loaded after the glob hook: the save reads game pieces, which load their folders.
const { cleanSave, findRegion } = await import('../src/shared/game/save')

const save = (characters: GameSave['characters']): GameSave => ({ characters } as unknown as GameSave)

test('entering a region records it for each character once', () => {
  const start = save({ a: { game: null, where: '' }, b: { game: null, where: '', found: ['north'] } })
  const next = findRegion(start, ['a', 'b', 'missing'], 'north')
  assert.deepEqual(next.characters.a.found, ['north'])
  assert.deepEqual(next.characters.b.found, ['north'])
  assert.equal('missing' in next.characters, false)
  assert.equal(findRegion(next, ['a', 'b'], 'north'), next)
})

test('found regions survive cleaning, without blanks or repeats', () => {
  const cleaned = cleanSave({ world: 'w', characters: { a: { game: null, where: '', found: ['north', '', 'north', 3, 'south'] }, b: { game: null, where: '' } } }, 's')
  assert.deepEqual(cleaned.characters.a.found, ['north', 'south'])
  assert.equal('found' in cleaned.characters.b, false)
})
