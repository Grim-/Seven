import './support/viteGlob'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'
import type { Catalog, ComponentDef, ComponentRecord, EntityRecord, GameEntity as Entity } from '../src/shared/game/core'
import type { MapLayerData } from '../src/shared/maps'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-loose-traits-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

// Loaded only once SEVEN_HOME points at the temp folder: it reaches the engine, which picks its data folder when loaded.
const { Body, Forms, Traits } = await import('../src/shared/game/components')
const { createComponent, GameEntity } = await import('../src/shared/game/core')
const { catalogData, catalogFrom, defTypes, starterDefs, CHARACTER_TEMPLATES, ITEM_TEMPLATES } = await import('../src/shared/game/defs')
const { gatherLooseTraits } = await import('../src/engine/conversions/trees/looseTraits')

const cat: Catalog = catalogFrom(catalogData(Object.fromEntries(defTypes().map((t) => [t.type, starterDefs(t)]))))
const body: ComponentDef = { type: 'body', stat: 'health', base: { health: 30 } }
const trait = (id: string): ComponentDef => ({ type: 'trait', id, label: id, comps: [{ type: 'reaction', signal: 'OnHurt', comps: [{ type: 'world.setFlag', on: 'OnUse', flag: id, value: 'true', scope: 'own' }] }] })
const saved = (def: ComponentDef): ComponentRecord => createComponent(def)!.toJSON()
const being = (...comps: ComponentRecord[]): EntityRecord => ({ uid: 'e1', template: { kind: 'character_template', id: '' }, name: 'bell', comps })
const load = (record: unknown): Entity => GameEntity.fromRecord(record as EntityRecord, cat)
const traitsOf = (entity: Entity): string[] => entity.comp(Traits)?.held.map((t) => t.id) ?? []
const lists = (entity: Entity): number => entity.comps.filter((c) => c instanceof Traits).length

describe('Loose traits', () => {
  it('go into a list of their own with their uses and cooldowns, and react again once loaded', () => {
    const ring = { ...saved(trait('ring')), state: { uses: 2 } }
    ring.comps[0].state = { ...ring.comps[0].state, cooldownLeft: 3 }
    const old = being(saved(body), ring)
    assert.deepEqual(traitsOf(load(old)), [], 'it is lost without the conversion')
    const r = gatherLooseTraits(old)
    assert.equal(r.count, 1)
    const bell = load(r.value)
    const [held] = bell.comp(Traits)!.held
    assert.equal(held.uid, ring.uid)
    assert.equal(held.uses, 2)
    assert.equal(held.cooldownLeft, 3)
    bell.start()
    bell.tickSim(3)
    const flags: unknown[] = []
    bell.comp(Body)!.damage(1, { type: 'fire', cause: 'test', source: null }, { view: (e: { data: Record<string, unknown> }) => void flags.push(e.data.flag) })
    assert.deepEqual(flags, ['ring'])
    assert.equal(gatherLooseTraits(r.value).count, 0)
  })

  it('join the list an entity already has, wherever it stands', () => {
    const r = gatherLooseTraits(being(saved(trait('a')), saved(body), saved({ type: 'traits', comps: [trait('b')] }), saved(trait('c'))))
    const entity = load(r.value)
    assert.deepEqual(traitsOf(entity), ['b', 'a', 'c'])
    assert.equal(lists(entity), 1)
  })

  it('are found on placed objects and entity definitions, and conditions about a trait are left alone', () => {
    const when = [{ type: 'trait', id: 'ring', activeOnly: true }]
    const door = { kind: 'object', name: 'Door', comps: [body, trait('ward'), { type: 'lockable', when }] }
    assert.deepEqual(gatherLooseTraits({ layers: [door] }).value, { layers: [{ ...door, comps: [body, { type: 'traits', comps: [trait('ward')] }, { type: 'lockable', when }] }] })
    const characters = defTypes().find((t) => t.type === CHARACTER_TEMPLATES)
    const def = { id: 'guard', name: 'Guard', values: { components: [trait('ward')] } }
    assert.deepEqual(gatherLooseTraits([def], characters).value, [{ ...def, values: { components: [{ type: 'traits', comps: [trait('ward')] }] } }])
  })

  it("leaves pieces that aren't an entity's own as they are", () => {
    const items = defTypes().find((t) => t.type === ITEM_TEMPLATES)
    const defs = [{ id: 'ring', name: 'Ring', values: { comps: [trait('ward')] } }]
    const r = gatherLooseTraits(defs, items)
    assert.equal(r.count, 0)
    assert.deepEqual(r.value, defs)
  })

  it("are found among a bonded inner being's pieces", () => {
    const bond = { ...saved({ type: 'bond', inner: [trait('hunger')] }), state: { held: [saved(trait('hunger'))] } }
    const { params, state } = (gatherLooseTraits(being(bond)).value as EntityRecord).comps[0]
    for (const kept of [params.inner, state.held]) assert.deepEqual((kept as { type: string }[]).map((c) => c.type), ['traits'])
  })

  it("keep a shifted body's traits and its form's apart, and both come back when it reverts and shifts", () => {
    const wolf: ComponentDef = { type: 'form', id: 'wolf', overlay: [trait('howl')] }
    const forms = saved({ type: 'forms', comps: [wolf] })
    const howl = saved(trait('howl'))
    forms.state = { layers: [{ form: 'wolf', overlay: [howl.uid], displaced: [saved(trait('oath'))], waiting: [] }] }
    const r = gatherLooseTraits(being(saved(body), saved({ type: 'traits', comps: [trait('brave')] }), forms, howl))
    const druid = load(r.value)
    druid.start()
    assert.deepEqual(traitsOf(druid), ['howl'])
    assert.equal(druid.comp(Forms)!.revert(), true)
    assert.deepEqual(traitsOf(druid), ['brave', 'oath'])
    assert.equal(lists(druid), 1)
    assert.equal(druid.comp(Forms)!.shift('wolf'), true)
    assert.deepEqual(traitsOf(druid), ['howl'])
    assert.equal(gatherLooseTraits(r.value).count, 0)
  })
})

describe('The loose traits conversion', () => {
  it('finds every place they are stored, backs each up, and leaves none', async () => {
    const { conversionById } = await import('../src/engine/conversions/registry')
    await import('../src/engine/conversions')
    const { pendingConversions, runConversions } = await import('../src/engine/conversions')
    const { maps } = await import('../src/engine/maps/store')
    const { worlds } = await import('../src/engine/worlds/store')
    const { saves } = await import('../src/engine/worlds/saves')
    const { npcs } = await import('../src/engine/worlds/npcs')
    const { mapObjectsStore } = await import('../src/engine/mapObjects/store')
    const { saveSheet, setGame, getSheet } = await import('../src/engine/library/sheets')
    const { gameDefs } = await import('../src/modules/game/store')
    const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
    const { mapObjects, newObject, withChildren } = await import('../src/shared/maps')
    const { addMap } = await import('./support/addMap')

    const door = { ...newObject('Door', 'door.png', { w: 32, h: 32 }, { x: 64, y: 64 }), comps: [body, trait('ward')] }
    const ground = completeMapLayer('Land', 8, 8)
    const map = maps.create('Town', { tile: { w: 32, h: 32 }, layers: [withChildren(ground, [...ground.layers, door]) as MapLayerData] })
    const world = worlds.create('Vale').id
    const own = await addMap(world, map.id)
    mapObjectsStore.save({ name: 'Door', comps: [body, trait('ward')] })
    gameDefs.save(CHARACTER_TEMPLATES, { name: 'Loose Guard', values: { components: [body, trait('ward')] } }, null)
    const hero = saveSheet({ title: 'Mira', fields: [], values: {} } as never).id
    setGame(hero, being(saved(body), saved(trait('ward'))))
    npcs.saveTemplate(world, { title: 'Bo', game: being(saved(body), saved(trait('ward'))) })
    const made = saves.create(world, 'Run', false)
    saves.write({ ...saves.get(made.id), placed: { spare: being(saved(body), saved(trait('ward'))) } } as never)

    const spec = conversionById('loose-traits-v1')!
    assert.ok(pendingConversions().some((p) => p.id === spec.id), 'it is listed')
    const affects = spec.inspect()!.affects.join('\n')
    for (const place of [`maps/${map.id}.json`, `worlds/${world}/maps/${own}.json`, 'mapObjects.json', `game/${CHARACTER_TEMPLATES}.json`, `pages (${getSheet(hero).title})`, 'npcs.json (Bo)', `saves/${made.id}.json`]) {
      assert.ok(affects.includes(place), `${place} is found in:\n${affects}`)
    }
    assert.equal(spec.collectBackup().length, spec.inspect()!.affects.length)

    await runConversions([spec.id])
    assert.equal(spec.inspect(), null)
    const types = (comps: readonly { type: string }[] | undefined) => comps?.map((c) => c.type)
    assert.deepEqual(types(mapObjects(maps.outline(map.id)!.map.layers)[0].comps), ['body', 'traits'])
    assert.deepEqual(types(mapObjects(worlds.outlineUse(world, own)!.instance.layers)[0].comps), ['body', 'traits'])
    assert.deepEqual(types(mapObjectsStore.get('door').comps), ['body', 'traits'])
    assert.deepEqual(traitsOf(load(getSheet(hero).game)), ['ward'])
    assert.deepEqual(traitsOf(load((saves.get(made.id).placed as Record<string, EntityRecord>).spare)), ['ward'])
  })

  it('is not needed after the older conversions that make traits', async () => {
    const { withTraitsListed } = await import('../src/engine/conversions/trees/looseTraits')
    const { convertTraitReactions } = await import('../src/engine/conversions/trees/traitReactions')
    const { convertBodyPieces } = await import('../src/engine/conversions/trees/bodyPieces')
    const reaction = withTraitsListed(convertTraitReactions)(being(saved({ type: 'reaction', id: 'crack', signal: 'OnHurt', comps: [] })))
    assert.deepEqual(traitsOf(load(reaction.value)), ['crack'])
    const flammable = withTraitsListed((v) => convertBodyPieces(v, (t) => `${t}_resist`))({ name: 'Crate', comps: [{ type: 'flammable' }] })
    assert.deepEqual((flammable.value as { comps: { type: string }[] }).comps.map((c) => c.type), ['traits'])
  })
})
