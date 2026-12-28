import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Catalog, ComponentDef } from '../src/shared/game/core'
import './support/viteGlob'

const { Abilities, Body, Buffs } = await import('../src/shared/game/components')
const { createComponent, GameEntity } = await import('../src/shared/game/core')
const { catalogData, catalogFrom, defTypes, starterDefs } = await import('../src/shared/game/defs')
const { dropLostConcentration } = await import('../src/modules/game/characters')

const cat: Catalog = catalogFrom(catalogData(Object.fromEntries(defTypes().map((t) => [t.type, starterDefs(t)]))))

function thing(name: string, defs: ComponentDef[]) {
  const entity = new GameEntity(name, { kind: 'character_template', id: '' }, name, cat)
  for (const def of defs) entity.add(createComponent(def)!)
  entity.start()
  return entity
}

const spell = (id: string, concentration: boolean): ComponentDef => ({
  type: 'ability',
  id,
  range: 30,
  concentration,
  comps: [{ type: 'action.applyBuff', buff: 'shielded' }]
})

function caster(spells: ComponentDef[]) {
  return thing('mage', [{ type: 'abilities', comps: spells }, { type: 'body', stat: 'health', base: { health: 500 } }])
}

const cast = (who: ReturnType<typeof caster>, id: string, target: ReturnType<typeof thing>) => {
  const used = who.comp(Abilities)!.find(id)!.use({ user: who, target, at: null, distance: 0 })
  assert.equal(used, true)
}

describe('concentration', () => {
  it('is a setting on the spell: casting it is held by the spell book, through a save', () => {
    const mage = caster([spell('hold', true)])
    const knight = thing('knight', [{ type: 'buffs' }])
    cast(mage, 'hold', knight)
    const held = mage.comp(Abilities)!.concentratingOn
    assert.ok(held)
    assert.equal(knight.comp(Buffs)!.held[0].upheldBy()?.cast, held)
    assert.equal(GameEntity.fromRecord(mage.toRecord(), cat).comp(Abilities)!.concentratingOn, held)
    assert.equal(GameEntity.fromRecord(knight.toRecord(), cat).comp(Buffs)!.held[0].upheldBy()?.cast, held)
  })

  it('a spell without it holds nothing, and what it leaves lasts', () => {
    const mage = caster([spell('plain', false)])
    const knight = thing('knight', [{ type: 'buffs' }])
    cast(mage, 'plain', knight)
    assert.equal(mage.comp(Abilities)!.concentratingOn, '')
    dropLostConcentration([mage, knight])
    assert.equal(knight.comp(Buffs)!.held.length, 1)
  })

  it('a heavy hit ends it, and everything the cast keeps going ends', () => {
    const mage = caster([spell('hold', true)])
    const knight = thing('knight', [{ type: 'buffs' }])
    cast(mage, 'hold', knight)
    mage.comp(Body)!.damage(100, { type: 'slashing', cause: 'test', source: null })
    assert.equal(mage.comp(Abilities)!.concentratingOn, '')
    dropLostConcentration([mage, knight])
    assert.equal(knight.comp(Buffs)!.held.length, 0)
  })

  it('casting another concentration spell ends the first one\'s effects', () => {
    const mage = caster([spell('hold', true), spell('ward', true)])
    const knight = thing('knight', [{ type: 'buffs' }])
    const squire = thing('squire', [{ type: 'buffs' }])
    cast(mage, 'hold', knight)
    cast(mage, 'ward', squire)
    dropLostConcentration([mage, knight, squire])
    assert.equal(knight.comp(Buffs)!.held.length, 0)
    assert.equal(squire.comp(Buffs)!.held.length, 1)
  })

  it('the save is the spell\'s own check against its own DC formula', () => {
    const easy = caster([{ ...spell('hold', true), concentrationDc: '0' }])
    const knight = thing('knight', [{ type: 'buffs' }])
    cast(easy, 'hold', knight)
    easy.comp(Body)!.damage(100, { type: 'slashing', cause: 'test', source: null })
    assert.notEqual(easy.comp(Abilities)!.concentratingOn, '', 'a DC of 0 is always met')
  })

  it('a concentration spell whose check is not defined cannot be cast', () => {
    const mage = caster([{ ...spell('hold', true), concentrationCheck: 'no_such_check' }])
    const knight = thing('knight', [{ type: 'buffs' }])
    const used = mage.comp(Abilities)!.find('hold')!.use({ user: mage, target: knight, at: null, distance: 0 })
    assert.match(String(used), /no_such_check/)
  })
})
