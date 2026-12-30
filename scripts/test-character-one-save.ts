import './support/viteGlob'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'
import type { GameSave } from '../src/shared/game/save'
import { leaveBattle, type BattleRecord } from '../src/shared/game/state/battle'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-one-save-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

// Loaded only once SEVEN_HOME points at the temp folder: it reaches the engine, which picks its data folder when loaded.
const { worlds } = await import('../src/engine/worlds/store')
const { saves } = await import('../src/engine/worlds/saves')
await import('../src/engine/worlds/playLayer')
const { createNewWorldSave, takeOut } = await import('../src/engine/worlds/party')
const { left } = await import('../src/engine/worlds/leaving/bus')
await import('../src/engine/worlds/leaving/people')
const { createComponent, GameEntity } = await import('../src/shared/game/core')
const { Trait, Traits } = await import('../src/shared/game/components')
const { gameCatalog } = await import('../src/modules/game/characters')
const { npcs } = await import('../src/engine/worlds/npcs')
const { promoteNpcToSheet } = await import('../src/engine/worlds/npcLifecycle')
const { getSheet, saveSheet, setGame } = await import('../src/engine/library/sheets')
const { defaultCharacterGameRecord } = await import('../src/engine/worlds/defaultGame')
const { npcActorId } = await import('../src/shared/worldNpcs')

const catalog = gameCatalog()
const recordOf = (name: string) => {
  const record = defaultCharacterGameRecord(name)
  assert.ok(record)
  return record
}
const newHero = (name: string): string => {
  const id = saveSheet({ title: name, fields: [], values: {} } as never).id
  setGame(id, recordOf(name))
  return id
}
const spot = { layer: 'ground', at: { x: 5, y: 5 } }
const mentions = (save: GameSave, who: string): string[] => [
  ...(who in save.characters ? ['characters'] : []),
  ...(save.party?.includes(who) ? ['party'] : []),
  ...(Object.values(save.stand).some((list) => who in list) ? ['stand'] : []),
  ...(save.battle?.queue.some((p) => p.id === who) ? ['battle'] : [])
]
const battleOf = (ids: string[], activeIndex: number): BattleRecord => ({
  id: 'b',
  map: 'm',
  layer: 'ground',
  round: 1,
  activeIndex,
  status: 'active',
  queue: ids.map((id) => ({ id, kind: 'sheet', faction: '', side: 'party', initiative: 1 })),
  economy: { actionUsed: true, bonusActionUsed: false, reactionUsedBy: Object.fromEntries(ids.map((id) => [id, true])) },
  logs: []
})

describe('A character is in one save at a time', () => {
  it('leaves nothing of them in the save they left, and takes their state along', () => {
    const world = worlds.create('Isekai').id
    const [hero, friend] = [newHero('Mira'), newHero('Bram')]
    const first = createNewWorldSave(world, 'One', { player: hero, companions: [friend] }).id
    setGame(hero, { ...recordOf('Mira'), name: 'Mira the Bold' })
    saves.change(first, (s) => ({ ...s, stand: { m: { [hero]: spot, [friend]: spot } }, battle: battleOf([hero, friend], 0) }))
    const second = createNewWorldSave(world, 'Two', { player: hero }).id
    assert.deepEqual(mentions(saves.get(first), hero), [])
    assert.deepEqual(saves.get(first).party, [friend])
    assert.ok(mentions(saves.get(first), friend).includes('battle'))
    assert.deepEqual(saves.get(second).party, [hero])
    assert.equal(getSheet(hero).save, second)
    assert.equal(getSheet(hero).game?.name, 'Mira the Bold')
  })
})

describe('Leaving a world', () => {
  const noting = (flag: string) => ({ type: 'reaction', signal: 'OnLeaveWorld', target: 'self', comps: [{ type: 'world.setFlag', on: 'OnUse', flag, value: 'true', scope: 'world' }] })
  const withReaction = (name: string, flag: string) => {
    const entity = GameEntity.fromRecord(recordOf(name), catalog)
    const trait = createComponent({ type: 'trait', id: 'wanderer', label: 'Wanderer', comps: [noting(flag)] })
    assert.ok(trait instanceof Trait)
    entity.ensure(Traits).add(trait)
    return entity.toRecord()
  }

  it('is heard by whoever leaves, and what they answer with happens in the save they leave', () => {
    const world = worlds.create('Moor').id
    const hero = newHero('Isolde')
    setGame(hero, withReaction('Isolde', 'mira_gone'))
    const first = createNewWorldSave(world, 'One', { player: hero }).id
    assert.equal(saves.get(first).flags.mira_gone, undefined)
    const second = createNewWorldSave(world, 'Two', { player: hero }).id
    assert.ok(saves.get(first).flags.mira_gone)
    assert.equal(saves.get(second).flags.mira_gone, undefined)
  })

  it('can be subscribed to by any system, with everything it changes written once', () => {
    const world = worlds.create('Dale').id
    const hero = newHero('Osric')
    const save = createNewWorldSave(world, 'One', { player: hero }).id
    const heard: string[] = []
    const off = left.on('OnLeaveWorld', (news) => {
      heard.push(news.payload.who)
      news.save = { ...news.save, flags: { ...news.save.flags, noted: true } }
    })
    let writes = 0
    const count = (): void => void (writes += 1)
    saves.on('changed', count)
    takeOut(hero)
    saves.off('changed', count)
    off()
    assert.deepEqual(heard, [hero])
    assert.equal(saves.get(save).flags.noted, true)
    assert.deepEqual(mentions(saves.get(save), hero), [])
    assert.equal(writes, 1)
  })
})

describe('Making an NPC a character', () => {
  it('puts them in the save being played and no other', () => {
    const world = worlds.create('Vale').id
    npcs.saveTemplate(world, { id: 'tom', title: 'Tom', fields: [], values: {}, game: recordOf('Tom') } as never)
    const actor = npcActorId(world, 'tom')
    const [played, other] = [createNewWorldSave(world, 'One').id, createNewWorldSave(world, 'Two').id]
    for (const id of [played, other]) saves.change(id, (s) => ({ ...s, party: [actor], stand: { m: { [actor]: spot } }, battle: battleOf([actor, 'x'], 0) }))
    saves.select(world, played)
    npcs.updateInSave(world, 'tom', { game: { ...recordOf('Tom'), name: 'Tom the Scarred' } } as never)
    const tom = promoteNpcToSheet(world, 'tom').id
    assert.deepEqual(mentions(saves.get(played), tom), ['characters', 'party', 'stand', 'battle'])
    assert.equal(getSheet(tom).save, played)
    assert.equal(getSheet(tom).game?.name, 'Tom the Scarred')
    for (const who of [tom, actor]) assert.deepEqual(mentions(saves.get(other), who), [])
    assert.ok(!('tom' in saves.get(other).npcs) && !('tom' in saves.get(played).npcs))
  })

  it('leaves someone else with the same id alone when they were only ever in this save', () => {
    const world = worlds.create('Fen').id
    const [played, other] = [createNewWorldSave(world, 'One').id, createNewWorldSave(world, 'Two').id]
    for (const id of [played, other]) saves.change(id, (s) => ({ ...s, npcs: { ...s.npcs, goblin: { title: 'Goblin', game: recordOf('Goblin') } } }))
    saves.select(world, played)
    promoteNpcToSheet(world, 'goblin')
    assert.ok(!('goblin' in saves.get(played).npcs))
    assert.ok(saves.get(other).npcs.goblin)
  })
})

describe('Leaving a battle', () => {
  it('keeps the turn with whoever has it', () => {
    const left = leaveBattle(battleOf(['a', 'b', 'c'], 2), 'a')
    assert.equal(left?.queue[left.activeIndex].id, 'c')
    assert.equal(left?.economy.actionUsed, true)
  })

  it('hands a fresh turn to the next in line when the one acting leaves', () => {
    const left = leaveBattle(battleOf(['a', 'b', 'c'], 2), 'c')
    assert.equal(left?.queue[left.activeIndex].id, 'a')
    assert.equal(left?.economy.actionUsed, false)
  })

  it('is over once nobody is left', () => {
    assert.equal(leaveBattle(battleOf(['a'], 0), 'a'), null)
  })
})
