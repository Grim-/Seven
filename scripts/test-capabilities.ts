import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ComponentDef } from '../src/shared/game/core'
import './support/viteGlob'

// Loaded after the glob hook: the game pieces, defs and signals load their folders.
const { Communicator, Inventory, Item } = await import('../src/shared/game/components')
const { createComponent, componentClass, componentsFor, ENTITY_HOST } = await import('../src/shared/game/core')
const { primaryCapabilityOf } = await import('../src/shared/game/capabilities')
const { isZoneRule, OPEN_REST } = await import('../src/shared/game/interfaces')
const { resolvePlaceNav, resolveZoneStack, summarizeZoneConditions } = await import('../src/shared/game/zones')

const groupOf = (type: string): string => primaryCapabilityOf(componentClass(type)!).id

describe('Piece picker groups give every piece one clean category', () => {
  it('assigns every piece to one sensible primary category with no duplicates or 1-item categories', () => {
    assert.equal(groupOf('container'), 'items')
    assert.equal(groupOf('lockable'), 'items')
    assert.equal(groupOf('bond'), 'character')
    assert.equal(groupOf('zone.safety'), 'zones')
    assert.equal(groupOf('place.map_portal'), 'travel')
    assert.equal(groupOf('body'), 'character')
    assert.equal(groupOf('world.triggerZone'), 'actions')

    const counts = new Map<string, number>()
    const offered = componentsFor(ENTITY_HOST).filter((Class) => !Class.AUTHORING)
    assert.equal(offered.some((c) => c.type === 'trait' || c.type === 'traits'), false, 'Traits must never appear in Add piece picker')
    for (const Class of offered) {
      if (Class.NOT_BUILT) continue
      const g = primaryCapabilityOf(Class)
      counts.set(g.id, (counts.get(g.id) ?? 0) + 1)
    }
    for (const [id, count] of counts) {
      assert.ok(count >= 2, `Category "${id}" only has ${count} piece — should not be a 1-item category`)
    }
  })

  it('assigns VfxEmitter into Triggers, Boards & Actions and bounds collected emitters', async () => {
    assert.equal(groupOf('vfx.emitter'), 'actions')
    const { collectMapVfxEmitters } = await import('../src/shared/mapVfxEmitters')
    const layers = Array.from({ length: 40 }, (_, i) => ({
      id: `torch_${i}`,
      kind: 'object' as const,
      name: `Torch ${i}`,
      visible: i !== 0,
      opacity: 1,
      offset: { x: i * 32, y: 64 },
      zoom: { min: 0, max: 10 },
      image: '',
      size: { w: 32, h: 32 },
      scale: 1,
      rotation: 0,
      comps: [{ type: 'vfx.emitter', params: { vfxPrefabId: 'torch_flame', trigger: i === 1 ? 'on_use' : 'loop', scale: 1.2, intensity: 1.5 } }]
    }))
    const collected = collectMapVfxEmitters(layers, 10)
    assert.equal(collected.length, 10, 'must strictly enforce maxEmitters cap')
    assert.equal(collected.some((e) => e.objectId === 'torch_0'), false, 'hidden objects must not emit')
    assert.equal(collected.some((e) => e.objectId === 'torch_1'), false, 'non-loop emitters must not be in looping list')
  })
})

describe('Zone rules describe themselves', () => {
  const places = { inn: { Name: 'Inn', Comps: [{ type: 'zone.safety', safeForRest: true, indoors: true }, { type: 'zone.encounters', chancePerHour: 5, chanceOnCamp: 20 }, { type: 'zone.aura', mode: 'apply', buffId: 'warm', intervalMinutes: 30 }] } }

  it('says whether a place rule stands in for the region rule', () => {
    const rules = ['zone.safety', 'zone.aura'].map((type) => createComponent({ type }))
    assert.deepEqual(rules.map((r) => isZoneRule(r) && r.overridesRegion()), [true, false])
  })

  it('writes the agent notes from each rule on the place', () => {
    const stack = resolveZoneStack({ spot: null, use: null, regions: {}, places, placeKey: 'inn' })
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
