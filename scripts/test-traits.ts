import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Catalog, ComponentDef } from '../src/shared/game/core'
import './support/viteGlob'

// Loaded after the glob hook: the game pieces, defs and signals load their folders.
const { Body, Trait } = await import('../src/shared/game/components')
const { createComponent, GameEntity } = await import('../src/shared/game/core')
const { catalogData, catalogFrom, defTypes, starterDefs, TRAIT_TEMPLATES } = await import('../src/shared/game/defs')
const { OnCast } = await import('../src/shared/game/signals/abilities/OnCast')
const { UsePayload } = await import('../src/shared/game/signals/payloads/UsePayload')
const { convertTraitReactions } = await import('../src/engine/conversions/trees/traitReactions')
type GameEntity = InstanceType<typeof GameEntity>

const cat: Catalog = catalogFrom(catalogData(Object.fromEntries(defTypes().map((t) => [t.type, starterDefs(t)]))))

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

const flag = (name: string): ComponentDef => ({ type: 'world.setFlag', on: 'OnUse', flag: name, value: 'true', scope: 'own' })
const body = (health: number): ComponentDef => ({ type: 'body', stat: 'health', base: { health } })
const hit = (type: string) => ({ type, cause: 'test', source: null })

describe('Traits hold reactions', () => {
  it('reacts to two different signals, each with its own fields and effects', () => {
    const flags: string[] = []
    const view = (e: { kind: string; data: Record<string, unknown> }) => void flags.push(String(e.data.flag))
    const door = thing('door', [
      body(30),
      {
        type: 'trait',
        id: 'warded_wood',
        label: 'Warded Wood',
        comps: [
          { type: 'reaction', signal: 'OnHurt', when: [{ type: 'is', field: 'type', value: 'fire' }], comps: [flag('burned')] },
          { type: 'reaction', signal: 'OnCast', comps: [flag('hummed')] }
        ]
      }
    ])
    door.comp(Body)!.damage(2, hit('slashing'), { view })
    door.comp(Body)!.damage(2, hit('fire'), { view })
    door.emit(OnCast, UsePayload.of({ action: 'bolt' }), { view })
    assert.deepEqual(flags, ['burned', 'hummed'])
    assert.deepEqual(door.comps.find((c) => c instanceof Trait)?.triggers(), ['OnHurt', 'OnCast'])
  })

  it('counts uses across all its reactions and is removed when it says so', () => {
    const flags: string[] = []
    const view = (e: { data: Record<string, unknown> }) => void flags.push(String(e.data.flag))
    const once = thing('totem', [
      body(30),
      {
        type: 'trait',
        id: 'once',
        maxUses: 1,
        consume: 'remove',
        comps: [
          { type: 'reaction', signal: 'OnHurt', comps: [flag('first')] },
          { type: 'reaction', signal: 'OnCast', comps: [flag('second')] }
        ]
      }
    ])
    once.comp(Body)!.damage(1, hit('slashing'), { view })
    once.emit(OnCast, UsePayload.of({ action: 'bolt' }), { view })
    assert.deepEqual(flags, ['first'])
    assert.equal(once.comps.some((c) => c instanceof Trait), false)
  })

  it('lets formulas read the signal that set it off as trigger.<field>', () => {
    const troll = thing('troll', [body(20), { type: 'trait', id: 'regrow', comps: [{ type: 'reaction', signal: 'OnHurt', comps: [{ type: 'action.heal', on: 'OnUse', who: 'caster', amount: 'trigger.amount' }] }] }])
    troll.comp(Body)!.damage(5, hit('slashing'))
    assert.equal(troll.comp(Body)!.get(), 20)
  })

  it('a reaction waits out its own cooldown', () => {
    const flags: string[] = []
    const view = (e: { data: Record<string, unknown> }) => void flags.push(String(e.data.flag))
    const bell = thing('bell', [body(30), { type: 'trait', id: 'ring', comps: [{ type: 'reaction', signal: 'OnHurt', cooldown: 6, comps: [flag('rang')] }] }])
    bell.comp(Body)!.damage(1, hit('slashing'), { view })
    bell.comp(Body)!.damage(1, hit('slashing'), { view })
    bell.tickSim(6)
    bell.comp(Body)!.damage(1, hit('slashing'), { view })
    assert.deepEqual(flags, ['rang', 'rang'])
  })

  it('refuses a reaction anywhere but a trait or buff', () => {
    const made = createComponent({ type: 'reaction', signal: 'OnHurt' })
    assert.ok(made)
    assert.notEqual(made.canApply(new GameEntity('x', { kind: 'character_template', id: '' }, 'x', cat)), true)
  })
})

describe('Converting stored traits to reactions', () => {
  it('moves a template trait\'s signal and effects into one reaction, keeping its passive parts', () => {
    const old = { type: 'trait', id: 'flammable', signal: 'OnHurt', when: [{ type: 'is', field: 'type', value: 'fire' }], target: 'self', consume: 'cooldown', comps: [{ type: 'buff.statBonus', stat: 'fire_resist', amount: -1 }, flag('burned')] }
    const r = convertTraitReactions([old])
    assert.equal(r.count, 1)
    assert.deepEqual(r.value, [
      {
        type: 'trait',
        id: 'flammable',
        consume: 'none',
        comps: [
          { type: 'buff.statBonus', stat: 'fire_resist', amount: -1 },
          { type: 'reaction', id: 'OnHurt', signal: 'OnHurt', when: [{ type: 'is', field: 'type', value: 'fire' }], target: 'self', comps: [flag('burned')] }
        ]
      }
    ])
    assert.equal(convertTraitReactions(r.value).count, 0)
  })

  it('converts a saved trait and its cooldown, and the result loads', () => {
    const effect = createComponent(flag('rang'))!.toJSON()
    const saved = { uid: 'e1', template: { kind: 'character_template', id: '' }, name: 'bell', comps: [{ uid: 't1', type: 'trait', params: { id: 'ring', signal: 'OnHurt', target: 'self', cooldown: 6 }, state: { uses: 2, cooldownLeft: 3 }, comps: [effect] }] }
    const r = convertTraitReactions(saved)
    assert.equal(r.count, 1)
    const entity = GameEntity.fromRecord(r.value as never, cat)
    const trait = entity.comps.find((c) => c instanceof Trait)!
    assert.equal(trait.uses, 2)
    assert.equal(trait.reactions[0].signal, 'OnHurt')
    assert.equal(trait.cooldownLeft, 3)
    assert.equal(trait.reactions[0].comps.length, 1)
  })

  it('puts a loose reaction into a trait, and leaves one in a buff alone', () => {
    const loose = { name: 'statue', comps: [{ type: 'reaction', id: 'crack', signal: 'OnHurt', comps: [] }, { type: 'buff', id: 'charged', comps: [{ type: 'reaction', signal: 'OnHit', comps: [] }] }] }
    const r = convertTraitReactions(loose)
    assert.equal(r.count, 1)
    const comps = (r.value as { comps: { type: string; comps: { type: string }[] }[] }).comps
    assert.deepEqual(comps.map((c) => c.type), ['trait', 'buff'])
    assert.equal(comps[0].comps[0].type, 'reaction')
  })

  it('converts trait definitions by their values', () => {
    const traitType = defTypes().find((t) => t.type === TRAIT_TEMPLATES)
    const defs = [{ id: 'spiky', name: 'Spiky', values: { signal: 'OnHurt', target: 'source', comps: [flag('spiked')] } }]
    const r = convertTraitReactions(defs, traitType)
    assert.equal(r.count, 1)
    assert.deepEqual(r.value, [{ id: 'spiky', name: 'Spiky', values: { comps: [{ type: 'reaction', id: 'OnHurt', signal: 'OnHurt', target: 'source', comps: [flag('spiked')] }] } }])
  })
})
