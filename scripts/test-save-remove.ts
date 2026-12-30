import './support/viteGlob'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'
import type { GameSave } from '../src/shared/game/save'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-save-remove-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

// Loaded only once SEVEN_HOME points at the temp folder: it reaches the engine, which picks its data folder when loaded.
const { worlds } = await import('../src/engine/worlds/store')
const { saves } = await import('../src/engine/worlds/saves')
await import('../src/engine/worlds/playLayer')
const { bring, removeSave } = await import('../src/engine/worlds/party')
const { getSheet, saveSheet, setGame, storedGame } = await import('../src/engine/library/sheets')
const { defaultCharacterGameRecord } = await import('../src/engine/worlds/defaultGame')

const world = worlds.create('Vale').id
const newHero = (name: string): string => {
  const id = saveSheet({ title: name, fields: [], values: {} } as never).id
  setGame(id, defaultCharacterGameRecord(name))
  return id
}
const newSave = (): string => saves.create(world, '', false).id
/** Lists someone in a save their page doesn't follow, as the same character played in several saves is. */
const alsoIn = (save: string, who: string, name: string): GameSave =>
  saves.change(save, (s) => ({ ...s, characters: { ...s.characters, [who]: { game: defaultCharacterGameRecord(name), where: '' } } }))

describe('Deleting a save', () => {
  it('leaves the same character alone in their other save', () => {
    const hero = newHero('Mira')
    const [played, old] = [newSave(), newSave()]
    bring(played, hero)
    alsoIn(old, hero, 'Mira long ago')
    const before = structuredClone(saves.get(played).characters[hero])
    assert.equal(removeSave(old), true)
    assert.equal(saves.read(old), null)
    assert.deepEqual(saves.get(played).characters[hero], before)
    assert.equal(getSheet(hero).save, played)
  })

  it('sends a character home with their state when their page follows it', () => {
    const hero = newHero('Bram')
    const played = newSave()
    bring(played, hero)
    saves.change(played, (s) => ({ ...s, characters: { ...s.characters, [hero]: { ...s.characters[hero], game: defaultCharacterGameRecord('Bram the Bold') } } }))
    assert.equal(removeSave(played), true)
    assert.equal(getSheet(hero).save, '')
    assert.equal(storedGame(hero).game?.name, 'Bram the Bold')
  })

  it('is not held up by someone who no longer exists, or by an NPC', () => {
    const save = newSave()
    alsoIn(save, 'nobody', 'Nobody')
    alsoIn(save, `@world:${world}/npc/bo`, 'Bo')
    assert.equal(removeSave(save), true)
    assert.equal(saves.read(save), null)
  })
})
