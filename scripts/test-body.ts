import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Catalog, ComponentDef, ComponentRecord, EntityRecord } from '../src/shared/game/core'
import type { GameSave } from '../src/shared/game/save'
import type { MapData } from '../src/shared/maps'
import './support/viteGlob'

// Loaded after the glob hook: the game pieces and defs load their folders.
const { Body, remainsOf } = await import('../src/shared/game/components')
const { createComponent, GameEntity } = await import('../src/shared/game/core')
const { catalogData, catalogFrom, defTypes, starterDefs } = await import('../src/shared/game/defs')
const { TRAIT_TEMPLATES } = await import('../src/shared/game/templateKinds')
const { convertBodyPieces, moveObjectHealth } = await import('../src/engine/conversions/trees/bodyPieces')
type GameEntity = InstanceType<typeof GameEntity>

const cat: Catalog = catalogFrom(catalogData(Object.fromEntries(defTypes().map((t) => [t.type, starterDefs(t)]))))
const resistOf = (t: string): string => cat.damageType(t)?.resistedBy || `${t}_resist`

function thing(name: string, defs: ComponentDef[]): GameEntity {
  const entity = new GameEntity(name, { kind: 'character_template', id: '' }, name, cat)
  for (const def of defs) {
    const made = createComponent(def)
    assert.ok(made, `could not build ${def.type}`)
    entity.add(made)
  }
  entity.start()
  return entity
}

const hit = (type: string) => ({ type, cause: 'test', source: null })

describe('Body', () => {
  it('uses the same damage rules for a goblin and a door', () => {
    const goblin = thing('goblin', [{ type: 'body', stat: 'health', base: { health: 20 } }])
    const door = thing('door', [{ type: 'body', stat: 'health', base: { health: 20 } }])
    assert.equal(goblin.comp(Body)!.damage(6, hit('slashing')), 6)
    assert.equal(door.comp(Body)!.damage(6, hit('slashing')), 6)
    assert.equal(goblin.comp(Body)!.get(), door.comp(Body)!.get())
  })

  it('reads resists from its own base values', () => {
    const stone = thing('stone', [{ type: 'body', stat: 'health', base: { health: 20, fire_resist: 1, bludgeoning_resist: -1 } }])
    const body = stone.comp(Body)!
    assert.equal(body.damage(8, hit('fire')), 0)
    assert.equal(body.damage(3, hit('bludgeoning')), 6)
  })

  it('is what other pools read their maximum from', () => {
    const hero = thing('hero', [{ type: 'body', stat: 'health', base: { health: 12, stamina: 7 } }, { type: 'resource', stat: 'stamina' }])
    assert.equal(hero.stat('stamina'), 7)
    assert.equal(hero.comp(Body)!.max(), 12)
  })

  it('goes down at zero, stays down, and comes back with revive', () => {
    const crate = thing('crate', [{ type: 'body', stat: 'health', base: { health: 5 }, downFlag: 'broken' }])
    const body = crate.comp(Body)!
    body.damage(50, hit('bludgeoning'))
    assert.equal(body.isDead, true)
    assert.equal(body.damage(5, hit('bludgeoning')), 0)
    body.revive(1)
    assert.equal(body.isDead, false)
    assert.equal(body.get(), 5)
  })

  it('keeps its state through a save', () => {
    const crate = thing('crate', [{ type: 'body', stat: 'health', base: { health: 9 } }])
    crate.comp(Body)!.damage(4, hit('slashing'))
    crate.comp(Body)!.setBase('armour', 14)
    const back = GameEntity.fromRecord(crate.toRecord(), cat)
    assert.equal(back.comp(Body)!.get(), 5)
    assert.equal(back.comp(Body)!.baseValue('armour'), 14)
  })

  it('leaves remains lootable and revivable unless it says otherwise', () => {
    assert.deepEqual(remainsOf(null, cat), { lootable: true, revivable: true })
    const record = thing('lich', [{ type: 'body', stat: 'health', lootable: false, revivable: false }]).toRecord()
    assert.deepEqual(remainsOf(record, cat), { lootable: false, revivable: false })
  })
})

describe('Flammable trait', () => {
  it('burns from fire damage and not from other damage', () => {
    const trait = cat.template(TRAIT_TEMPLATES, 'flammable')
    assert.ok(trait, 'the Flammable trait ships built in')
    const door = thing('door', [{ type: 'body', stat: 'health', base: { health: 30 } }, trait])
    const sent: { kind: string; data: Record<string, unknown> }[] = []
    const view = (event: { kind: string; data: Record<string, unknown> }) => void sent.push(event)
    door.comp(Body)!.damage(3, hit('slashing'), { view })
    assert.equal(sent.length, 0)
    door.comp(Body)!.damage(3, hit('fire'), { view })
    assert.deepEqual(sent.map((e) => [e.kind, e.data.flag, e.data.scope]), [['set_flag', 'burned', 'own']])
  })
})

describe('Body conversion', () => {
  it('merges stored character pieces into one Body, keeping live state', () => {
    const record: EntityRecord = {
      uid: 'hero',
      template: { kind: 'character_template', id: '' },
      name: 'Hero',
      comps: [
        { uid: 's1', type: 'stats', params: { base: { str: 14 } }, state: { base: { str: 16 } }, comps: [] },
        { uid: 'p1', type: 'progression', params: { level: 2 }, state: {}, comps: [] },
        { uid: 'h1', type: 'health', params: { stat: 'health' }, state: { current: 3, dead: false, cause: null }, comps: [] },
        { uid: 'm1', type: 'mortality', params: { onDeath: 'decay', lootable: false, resurrectable: true }, state: {}, comps: [] }
      ]
    }
    const r = convertBodyPieces(record, resistOf)
    const comps = (r.value as EntityRecord).comps
    assert.deepEqual(comps.map((c) => c.type), ['body', 'progression'])
    const body = comps[0]
    assert.equal(body.uid, 's1')
    assert.equal(body.params.lootable, false)
    assert.equal(body.state.current, 3)
    assert.deepEqual(body.state.base, { str: 16 })
    const hero = GameEntity.fromRecord(r.value as EntityRecord, cat)
    assert.equal(hero.comp(Body)!.value('str'), 16)
    assert.equal(hero.comp(Body)!.get(), 3)
  })

  it('turns a destructible, flammable map object into Body and a Flammable trait', () => {
    const object = { id: 'door', comps: [{ type: 'destructible', maxHp: 25, immuneTo: ['poison'], vulnerableTo: ['fire'], brokenFlag: 'smashed', breakMessage: 'Crack!' }, { type: 'flammable', ignitesOn: ['fire'], burnFlag: 'charred', destroysOnBurn: false }, { type: 'lockable' }] }
    const r = convertBodyPieces(object, resistOf)
    const comps = (r.value as { comps: ComponentDef[] }).comps
    assert.deepEqual(comps.map((c) => c.type), ['body', 'trait', 'lockable'])
    assert.deepEqual(comps[0].base, { health: 25, poison_resist: 1, fire_resist: -1 })
    assert.equal(comps[0].downFlag, 'smashed')
    assert.equal(comps[0].downMessage, 'Crack!')
    const reaction = (comps[1].comps as ComponentDef[])[0]
    assert.equal(reaction.type, 'reaction')
    assert.equal(reaction.signal, 'OnHurt')
    assert.deepEqual((reaction.comps as ComponentDef[]).map((p) => [p.type, p.flag]), [['world.setFlag', 'charred']])
  })

  it('moves saved object damage onto the placed object', () => {
    const map = { id: 'yard', layers: [{ kind: 'object', id: 'door', name: 'Door', comps: [{ type: 'body', stat: 'health', base: { health: 25 } }] }] } as unknown as MapData
    const save = { placed: {}, objects: { yard: { door: { locked: true } } } } as unknown as GameSave
    const raw = { objects: { yard: { door: { hp: 10, locked: true, burning: true } } } }
    const moved = moveObjectHealth(save, raw, (id) => (id === 'yard' ? map : null), cat, resistOf)
    assert.equal(moved.count, 1)
    const placed = moved.save.placed['placed:yard:door'] as EntityRecord
    const body = placed.comps.find((c: ComponentRecord) => c.type === 'body')!
    assert.equal(body.state.current, 10)
    assert.deepEqual((moved.save as GameSave & { objects: Record<string, Record<string, unknown>> }).objects.yard.door, { locked: true })
  })

  it('leaves data without old pieces alone', () => {
    const r = convertBodyPieces({ comps: [{ type: 'body', stat: 'health' }, { type: 'lockable' }] }, resistOf)
    assert.equal(r.count, 0)
  })
})
