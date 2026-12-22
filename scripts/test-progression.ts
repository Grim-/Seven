import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Catalog, ComponentDef, ComponentRecord, EntityRecord } from '../src/shared/game/core'
import './support/viteGlob'

// Loaded after the glob hook: the game pieces and defs load their folders.
const { Progression } = await import('../src/shared/game/components')
const { createComponent, evaluate, GameEntity } = await import('../src/shared/game/core')
const { catalogData, catalogFrom, defTypes, starterDefs } = await import('../src/shared/game/defs')
const { checkBonus } = await import('../src/shared/game/rules')
const { clutchSignalsOf } = await import('../src/shared/game/components/progression/classDefs')
const { convertProgressionPieces, dropClassCurves } = await import('../src/engine/conversions/trees/progressionPieces')
type GameEntity = InstanceType<typeof GameEntity>
type Progression = InstanceType<typeof Progression>

const cat: Catalog = catalogFrom(catalogData(Object.fromEntries(defTypes().map((t) => [t.type, starterDefs(t)]))))
const BODY: ComponentDef = { type: 'body', stat: 'health', base: { health: 10, str: 10, dex: 10, int: 10 } }

function hero(progression: Record<string, unknown> = {}): { entity: GameEntity; prog: Progression } {
  const entity = new GameEntity('hero', { kind: 'character_template', id: '' }, 'Hero', cat)
  for (const def of [BODY, { type: 'progression', ...progression }]) {
    const made = createComponent(def)
    assert.ok(made, `could not build ${def.type}`)
    entity.add(made)
  }
  entity.start()
  return { entity, prog: entity.comp(Progression)! }
}

const athletics = () => cat.check('athletics')!

describe('Progression', () => {
  it('raises the character level from one XP pool on the 5e table', () => {
    const { prog } = hero()
    prog.grantXp(299)
    assert.equal(prog.level, 1)
    prog.grantXp(1)
    assert.equal(prog.level, 2)
    assert.equal(prog.xp, 0)
    assert.equal(prog.xpNeeded(), 600)
  })

  it('stops XP at the level cap', () => {
    const { prog } = hero({ maxLevel: 2 })
    prog.grantXp(100000)
    assert.equal(prog.level, 2)
    assert.equal(prog.xpNeeded(), 0)
  })

  it('reads its rules from the 5e ruleset by default', () => {
    const { prog } = hero()
    assert.equal(prog.ruleset()?.id, 'dnd5e')
    assert.equal(prog.maxLevel, 20)
    assert.equal(prog.xpNeeded(), 300)
  })

  it('shows a missing ruleset and does not level by guesswork', () => {
    const { prog } = hero({ ruleset: 'nope' })
    prog.grantXp(1000)
    assert.equal(prog.level, 1)
    assert.equal(prog.proficiency(), 0)
    assert.ok(prog.tooltipRows().some((r) => r.value === 'nope (missing)'))
  })

  it('binds clutch offers to the signals class definitions name', () => {
    const { entity } = hero()
    assert.deepEqual(clutchSignalsOf(entity), ['OnHurt'])
  })

  it('takes its XP rule as a formula', () => {
    const { prog } = hero({ xpToNext: '100' })
    prog.grantXp(250)
    assert.equal(prog.level, 3)
  })

  it('puts a new level into the only class, with its rewards', () => {
    const { entity, prog } = hero()
    assert.equal(prog.grantClass('warrior').ok, true)
    prog.grantXp(300)
    assert.equal(prog.byId('warrior')!.level, 2)
    assert.equal(prog.unspent, 0)
    assert.equal(entity.stat('armour'), (cat.stat('armour')?.default ?? 0) + 1)
  })

  it('leaves a new level unspent with several classes, to spend on one', () => {
    const { prog } = hero()
    prog.grantClass('warrior')
    prog.grantClass('rogue')
    assert.equal(prog.level, 2)
    prog.grantXp(600)
    assert.equal(prog.level, 3)
    assert.equal(prog.unspent, 1)
    assert.equal(prog.levelClass('rogue', 2), true)
    assert.equal(prog.unspent, 0)
    assert.notEqual(prog.levelClass('rogue', 3), true)
  })

  it('grants a class at any level, free or spending unspent levels', () => {
    const { entity, prog } = hero()
    prog.grantClass('mage')
    assert.equal(prog.grantClass('warrior', { level: 20 }).ok, true)
    assert.equal(prog.level, 21)
    assert.equal(prog.byId('warrior')!.grantedLevels.length, 3)
    assert.equal(entity.comp(Progression)!.tierOf('athletics'), 2)
    assert.equal(prog.grantClass('rogue', { level: 2, cost: 'spend' }).ok, false)
    prog.setLevel(23)
    assert.equal(prog.unspent, 2)
    assert.equal(prog.grantClass('rogue', { level: 2, cost: 'spend' }).ok, true)
    assert.equal(prog.level, 23)
  })

  it('adds proficiency by tier and level, plus flat bonuses', () => {
    const { entity, prog } = hero()
    const base = checkBonus(entity, athletics())
    prog.setTier('athletics', 1)
    assert.equal(checkBonus(entity, athletics()), base + 2)
    prog.setTier('athletics', 2)
    assert.equal(checkBonus(entity, athletics()), base + 4)
    prog.setLevel(5)
    assert.equal(checkBonus(entity, athletics()), base + 6)
    prog.setBonus('athletics', 1)
    assert.equal(checkBonus(entity, athletics()), base + 7)
  })

  it('lets formulas read user.level and user.proficiency', () => {
    const { entity, prog } = hero({ level: 9 })
    assert.equal(prog.proficiency(), 4)
    assert.equal(evaluate('level + proficiency', { value: (n) => entity.stat(n) ?? undefined }), 13)
  })

  it('keeps classes and their rewards through a save', () => {
    const { entity, prog } = hero()
    prog.grantClass('warrior', { level: 3 })
    const back = GameEntity.fromRecord(entity.toRecord(), cat).comp(Progression)!
    assert.equal(back.level, 3)
    assert.equal(back.byId('warrior')!.level, 3)
    assert.deepEqual(back.byId('warrior')!.grantedLevels, [1, 2, 3])
  })
})

describe('Progression conversion', () => {
  const record = (uid: string, type: string, params: Record<string, unknown>, state: Record<string, unknown> = {}, comps: ComponentRecord[] = []): ComponentRecord => ({ uid, type, params, state, comps })

  it('merges Level & XP, Classes and Skills on a saved character', () => {
    const entity: EntityRecord = {
      uid: 'h',
      name: 'Hero',
      source: { kind: 'character_template', id: '' },
      comps: [
        record('b', 'body', { stat: 'health', base: {} }),
        record('p', 'progression', { level: 2, xp: 40, curve: 'fast' }),
        record('c', 'classes', {}, { pendingUnlocks: [{ classId: 'berserker' }] }, [
          record('w', 'character_class', { id: 'warrior', level: 3, xp: 90 }, { grantedLevels: [1, 2, 3], skillBonuses: { athletics: 2 } }),
          record('m', 'character_class', { id: 'mage', level: 1, xp: 0 })
        ]),
        record('s', 'skills', { ranks: { stealth: 2, arcana: 0 } })
      ]
    } as unknown as EntityRecord
    const r = convertProgressionPieces(entity)
    assert.equal(r.count, 1)
    const out = r.value as EntityRecord
    assert.deepEqual(out.comps.map((c) => c.type), ['body', 'progression'])
    const prog = out.comps[1]
    assert.equal(prog.uid, 'p')
    assert.equal(prog.params.level, 4)
    assert.equal(prog.params.xp, 40)
    assert.equal('curve' in prog.params, false)
    assert.deepEqual(prog.params.bonuses, { stealth: 2 })
    assert.deepEqual(prog.state.pendingUnlocks, [{ classId: 'berserker' }])
    assert.deepEqual(prog.comps.map((c) => [c.params.id, c.params.level, 'xp' in c.params]), [['warrior', 3, false], ['mage', 1, false]])

    const loaded = GameEntity.fromRecord(out, cat).comp(Progression)!
    assert.equal(loaded.unspent, 0)
    assert.equal(loaded.bonus('stealth'), 2)
    assert.equal(convertProgressionPieces(out).count, 0)
  })

  it('merges template piece lists', () => {
    const r = convertProgressionPieces({ comps: [{ type: 'progression', level: 1, xp: 0, curve: 'standard' }, { type: 'classes' }, { type: 'skills', ranks: {} }, { type: 'traits' }] })
    assert.deepEqual(r.value, { comps: [{ type: 'progression', level: 1, xp: 0, bonuses: {} }, { type: 'traits' }] })
  })

  it('leaves new data alone', () => {
    assert.equal(convertProgressionPieces({ comps: [{ type: 'progression', level: 3, xp: 0 }] }).count, 0)
  })

  it('drops XP curves from class definitions', () => {
    const r = dropClassCurves([{ id: 'warrior', values: { curve: 'fast', tags: [] } }, { id: 'mage', values: { tags: [] } }])
    assert.equal(r.count, 1)
    assert.deepEqual(r.value, [{ id: 'warrior', values: { tags: [] } }, { id: 'mage', values: { tags: [] } }])
  })
})
