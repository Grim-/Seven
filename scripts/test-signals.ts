import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Catalog } from '../src/shared/game/core'
import './support/viteGlob'

// Loaded after the glob hook: the game pieces, defs and signals load their folders.
const { Body, MAX_CHAIN_DEPTH } = await import('../src/shared/game/components')
const { createComponent, GameEntity, SignalPayload, blankPayload, signalDef, signalFields, signals, signalsCarrying } = await import('../src/shared/game/core')
const { catalogData, catalogFrom, defTypes, starterDefs } = await import('../src/shared/game/defs')
const { DamagePayload } = await import('../src/shared/game/signals/payloads/DamagePayload')
const { BeforeDeathPayload } = await import('../src/shared/game/signals/payloads/BeforeDeathPayload')
const { OnHurt } = await import('../src/shared/game/signals/body/OnHurt')
type GameEntity = InstanceType<typeof GameEntity>

const cat: Catalog = catalogFrom(catalogData(Object.fromEntries(defTypes().map((t) => [t.type, starterDefs(t)]))))

function thing(name: string, defs: Parameters<typeof createComponent>[0][]): GameEntity {
  const entity = new GameEntity(name, { kind: 'character_template', id: '' }, name, cat)
  for (const def of defs) {
    const made = createComponent(def)
    assert.ok(made, `could not build ${def.type}`)
    entity.add(made)
  }
  entity.start()
  return entity
}

describe('Typed signals', () => {
  it('declares every game signal with a payload class', () => {
    const all = signals()
    assert.ok(all.length >= 39)
    for (const s of all) assert.ok(s.payload.prototype instanceof SignalPayload || s.payload === SignalPayload, `${s.id} carries a payload class`)
    assert.equal(signalDef('OnHurt')?.payload, DamagePayload)
    assert.equal(signalDef('NoSuchSignal'), null)
  })

  it('builds payloads from their declared fields and reads them back as plain data', () => {
    const hurt = DamagePayload.of({ amount: 4, type: 'fire' })
    assert.deepEqual(hurt.toData(), { amount: 4, type: 'fire', cause: '', source: null })
    assert.deepEqual(BeforeDeathPayload.of({ overflow: 3 }).toData(), { cause: null, source: null, overflow: 3 })
  })

  it('lists every signal in a payload family, subclasses included', () => {
    const ids = signalsCarrying(DamagePayload).map((s) => s.id).sort()
    assert.deepEqual(ids, ['OnDamageDealt', 'OnHealthLost', 'OnHit', 'OnHurt'])
  })

  it('gives a signal named only by id its declared payload at defaults', () => {
    assert.ok(blankPayload('OnHurt') instanceof DamagePayload)
    assert.equal(blankPayload('SomeWireSignal').constructor, SignalPayload)
  })

  it('lists each field once with the signals that carry it', () => {
    const amount = signalFields().find((f) => f.id === 'amount')
    assert.ok(amount?.signals.includes('OnHurt'))
    assert.ok(amount?.signals.includes('OnHealed'))
  })

  it('hands handlers the typed payload and the run context beside it', () => {
    const hero = thing('hero', [{ type: 'body', stat: 'health', base: { health: 20 } }])
    const heard: { amount: number; depth: number | undefined }[] = []
    hero.on(OnHurt, (payload, context) => heard.push({ amount: payload.amount, depth: context.chainDepth }))
    hero.comp(Body)!.damage(5, { type: 'slashing', cause: 'test', source: null }, { chainDepth: 2 })
    assert.deepEqual(heard, [{ amount: 5, depth: 2 }])
  })

  it('stops a trait reacting once the chain is too deep', () => {
    const sent: string[] = []
    const thorns = thing('bush', [
      { type: 'body', stat: 'health', base: { health: 50 } },
      { type: 'trait', id: 'mark', label: 'Mark', comps: [{ type: 'reaction', signal: 'OnHurt', target: 'self', comps: [{ type: 'world.setFlag', on: 'OnUse', flag: 'hit', value: 'true', scope: 'own' }] }] }
    ])
    const view = (e: { kind: string }) => void sent.push(e.kind)
    thorns.comp(Body)!.damage(1, { type: 'slashing', cause: 'test', source: null }, { view, chainDepth: MAX_CHAIN_DEPTH - 1 })
    thorns.comp(Body)!.damage(1, { type: 'slashing', cause: 'test', source: null }, { view, chainDepth: MAX_CHAIN_DEPTH })
    assert.deepEqual(sent, ['set_flag'])
  })
})
