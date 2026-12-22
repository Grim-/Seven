import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ComponentDef } from '../src/shared/game/core'
import './support/viteGlob'

// Loaded after the glob hook: the game pieces, defs and signals load their folders.
const { Communicator, Inventory, Item } = await import('../src/shared/game/components')
const { createComponent, componentClass } = await import('../src/shared/game/core')
const { capabilitiesOf } = await import('../src/shared/game/capabilities')
const { isZoneRule, OPEN_REST } = await import('../src/shared/game/interfaces')
const { resolvePlaceNav, resolveZoneStack, summarizeZoneConditions } = await import('../src/shared/game/zones')

const groupsOf = (type: string): string[] => capabilitiesOf(componentClass(type)!).map((c) => c.id)

describe('Piece picker groups come from what pieces can do', () => {
  it('puts a piece under every capability it has', () => {
    assert.deepEqual(groupsOf('container'), ['items'])
    assert.deepEqual(groupsOf('lockable'), ['locks'])
    assert.deepEqual(groupsOf('bond'), ['identity', 'captors', 'animate'])
    assert.deepEqual(groupsOf('zone.safety'), ['rest', 'zones'])
    assert.deepEqual(groupsOf('place.map_portal'), ['travel'])
    assert.deepEqual(groupsOf('body'), ['vitals'])
  })

  it('offers pieces nothing reads yet under Not Built Yet', () => {
    assert.deepEqual(groupsOf('vfx.emitter'), ['not_built'])
  })
})

describe('Zone rules describe themselves', () => {
  const places = { inn: { Name: 'Inn', Comps: [{ type: 'zone.safety', safeForRest: true, indoors: true }, { type: 'zone.encounters', chancePerHour: 5, chanceOnCamp: 20 }, { type: 'zone.aura', mode: 'apply', buffId: 'warm', intervalMinutes: 30 }] } }

  it('says whether a place rule stands in for the region rule', () => {
    const rules = ['zone.safety', 'zone.aura'].map((type) => createComponent({ type }))
    assert.deepEqual(rules.map((r) => isZoneRule(r) && r.overridesRegion()), [true, false])
  })

  it('writes the agent notes from each rule on the place', () => {
    const stack = resolveZoneStack({ point: null, use: null, regions: {}, places, placeKey: 'inn' })
    assert.deepEqual(summarizeZoneConditions(stack), ['Safe indoor haven (rests are safe)', 'Zone aura: applies warm every 30 min', 'Danger: 5%/hr wandering encounters'])
    assert.deepEqual(stack.safety?.restTerms(), { ...OPEN_REST, setsRespawn: false, safe: true })
  })
})

describe('Passages own their travel time and seal', () => {
  const places: Record<string, Record<string, unknown>> = {
    hall: { Name: 'Hall', Exits: [{ ref: 'vault' }] },
    vault: { Name: 'Vault', Comps: [{ type: 'place.map_portal', targetMapId: 'deep', travelMinutes: 15, requiredFlag: 'vault_key', lockedMessage: 'Barred.' }] }
  }

  it('is sealed until its flag is set', () => {
    const shut = resolvePlaceNav('hall', places).passages[0]
    assert.deepEqual([shut.locked, shut.lockedMessage, shut.travelMinutes], [true, 'Barred.', 15])
    const open = resolvePlaceNav('hall', places, { vault_key: true }).passages[0]
    assert.deepEqual([open.locked, open.lockedMessage], [false, null])
  })
})

describe('Devices work where they are', () => {
  const device = (requiresEquipped: boolean): InstanceType<typeof Communicator> => createComponent({ type: 'communicator', requiresEquipped } as ComponentDef) as InstanceType<typeof Communicator>

  it('works innate, and carried only when it need not be worn', () => {
    assert.equal(device(true).usable(), true)
    for (const needsWearing of [true, false]) {
      const stone = new Item({ id: 'stone' })
      const comm = device(needsWearing)
      stone.add(comm)
      const bag = createComponent({ type: 'inventory', slots: 5 }) as InstanceType<typeof Inventory>
      bag.add(stone)
      assert.equal(comm.usable(), !needsWearing)
    }
  })
})
