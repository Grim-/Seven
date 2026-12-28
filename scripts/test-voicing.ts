import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import type { Catalog, ComponentDef } from '../src/shared/game/core'
import './support/viteGlob'

const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-voicing-'))
process.env.SEVEN_HOME = tmpHome
after(() => fs.rmSync(tmpHome, { recursive: true, force: true }))

// Loaded after the glob hook and the temp home: pieces, defs, stores and the game catalog.
const { Lockable, Mind, Reaction } = await import('../src/shared/game/components')
const { actsOf, Component, createComponent, GameEntity, registerComponent } = await import('../src/shared/game/core')
const { catalogData, catalogFrom, defTypes, starterDefs } = await import('../src/shared/game/defs')
const { whatYouAre } = await import('../src/shared/game/whatYouAre')
const { piecesInPlay } = await import('../src/shared/game/piecesInPlay')
await import('../src/modules/game/characters')
const { worlds } = await import('../src/engine/worlds/store')
const { maps } = await import('../src/engine/maps/store')
const { outlineEdit } = await import('../src/shared/mapLayers')
const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
const { changeLayer } = await import('../src/shared/maps')
const { saves } = await import('../src/engine/worlds/saves')
const { factions } = await import('../src/engine/factions/store')
const { saveSheet } = await import('../src/engine/library/sheets')
const { sideOf } = await import('../src/engine/effects/run')
const { addMap } = await import('./support/addMap')
const { extraToolsFor } = await import('../src/engine/tools/extra')
const { promoteToSheet, voiceThing } = await import('../src/engine/worlds/voicing')
await import('../src/engine/worlds/placedSpawn')
type GameEntity = InstanceType<typeof GameEntity>

const cat: Catalog = catalogFrom(catalogData(Object.fromEntries(defTypes().map((t) => [t.type, starterDefs(t)]))))

const door: ComponentDef[] = [
  { type: 'lockable', dc: 15, keyItemId: 'shortsword' },
  { type: 'mind', persona: '' }
]

function thing(name: string, defs: ComponentDef[]): GameEntity {
  const entity = new GameEntity(name, { kind: 'character_template', id: '' }, name, cat)
  for (const def of defs) entity.add(createComponent(def)!)
  entity.start()
  return entity
}

const actEnum = (tool: { params: { properties?: Record<string, unknown> } }): string[] => (tool.params.properties?.act as { enum: string[] }).enum

const self = (entity: GameEntity) => ({ actor: entity, args: {}, rollDie: () => 1, rollLoot: () => null, setFlag: () => undefined })

describe('Pieces declare their acts', () => {
  it('offers Unlock only while locked, and Lock only while open', () => {
    const gate = thing('Large Gate', door)
    const ids = () => gate.comp(Lockable)!.acts().filter((a) => a.available).map((a) => a.id)
    assert.deepEqual(ids(), ['unlock'])
    gate.perform('unlock', self(gate))
    assert.deepEqual(ids(), ['lock'])
  })

  it('a thing unlocks and locks itself with no roll and no key', () => {
    const gate = thing('Large Gate', door)
    assert.equal(gate.perform('unlock', self(gate))!.ok, true)
    assert.equal(gate.comp(Lockable)!.isLocked(), false)
    assert.equal(gate.perform('lock', self(gate))!.ok, true)
    assert.equal(gate.comp(Lockable)!.isLocked(), true)
  })

  it('wires see acts and reactions as one list', () => {
    const gate = thing('Large Gate', [...door, { type: Reaction.type, id: 'ring', on: 'ring' }])
    const signals = actsOf(gate.comps).map((s) => s.signal)
    assert.ok(signals.includes('unlock') && signals.includes('lock'))
  })
})

describe('A thing knows what it is', () => {
  it('lists its pieces, their state and the acts it can do now, and who owns it', () => {
    const gate = thing('Large Gate', door)
    gate.owner = 'bandits'
    const text = whatYouAre(gate, { sort: 'a map object', owner: { name: 'Bandits', towardSpeaker: 'hostile' } })
    assert.match(text, /You are a map object "Large Gate"/)
    assert.match(text, /Owned by: Bandits \(hostile/)
    assert.match(text, /Lockable \(.*\).*Acts: unlock\./)
    assert.match(text, /Mind/)
  })

  it('keeps its owner through a save', () => {
    const gate = thing('Large Gate', door)
    gate.owner = 'bandits'
    const back = GameEntity.fromRecord(gate.toRecord(), cat)
    assert.equal(back.ownedBy(), 'bandits')
  })

  it('a mind with no sheet can talk and can be made a character; with one it only talks', () => {
    const gate = thing('Large Gate', door)
    const verbs = () => gate.comp(Mind)!.affordances().map((v) => v.id)
    assert.deepEqual(verbs(), ['talk', 'uplift'])
    gate.comp(Mind)!.speakThrough('gate_keeper')
    assert.deepEqual(verbs(), ['talk'])
  })
})

describe('Talking to a placed thing', () => {
  const world = worlds.create('Voice Realm').id
  factions.seedStarters(world)
  saves.create(world, 'Run', false)
  const hall = completeMapLayer('Hall', 8, 8)
  const gate = { kind: 'object', id: 'gate', name: 'Large Gate', image: 'gate.png', size: { w: 32, h: 32 }, visible: true, opacity: 1, offset: { x: 0, y: 0 }, zoom: { min: null, max: null }, comps: door, owner: 'bandits' }
  const map = maps.create('Gatehouse', { layers: [{ ...hall, layers: [...hall.layers, gate as never] }] }).id
  const at = { map, id: 'gate' }
  const guard = saveSheet({ id: null, title: 'Guard', fields: [], values: {}, faction: 'town_guard' })
  before(() => addMap(world, map))

  it('spawns nothing until someone stands on the map, then every placed thing once', () => {
    const run = saves.currentOrNull(world)!
    assert.equal(Object.keys(run.placed).length, 0)
    saves.write({ ...run, stand: { [map]: { [guard.id]: { layer: hall.id, at: { x: 0, y: 0 } } } } })
    const spawned = Object.values(saves.currentOrNull(world)!.placed)
    assert.equal(spawned.length, 1)
    assert.equal(GameEntity.fromRecord(spawned[0], cat).ownedBy(), 'bandits')
  })

  it('runs each piece\'s onSpawned once ever, not on later writes or loads', () => {
    let calls = 0
    class SpawnCounter extends Component {
      static readonly type = 'test_spawn_counter'
      onSpawned(): void {
        calls++
      }
    }
    registerComponent(SpawnCounter)
    const run = saves.currentOrNull(world)!
    const outline = worlds.mapOutline(world, map)!
    const bell = { kind: 'object', id: 'bell', name: 'Bell', image: 'bell.png', size: { w: 8, h: 8 }, visible: true, opacity: 1, offset: { x: 0, y: 0 }, zoom: { min: null, max: null }, comps: [{ type: SpawnCounter.type }] }
    const next = { ...outline.use.instance, layers: changeLayer(outline.use.instance.layers, hall.id, (l) => ({ ...(l as typeof hall), layers: [...(l as typeof hall).layers, bell as never] })) }
    worlds.saveMapParts(world, { ...outline.use, instance: next }, outlineEdit({ map: outline.use.instance, layers: outline.layers }, next))
    saves.write(run)
    saves.write(saves.currentOrNull(world)!)
    sideOf(world, { placed: { map, id: 'bell' } }).persist()
    assert.equal(calls, 1)
    assert.ok(sideOf(world, { placed: at }).entity.comp(Lockable))
  })

  it('hands the agent what it is and exactly the acts it can do', async () => {
    const voiced = voiceThing({ session: 's1', world, at, speakerSheet: guard.id })
    assert.match(voiced.whatYouAre, /Owned by: Outlaws & Bandits \(hostile/)
    assert.match(voiced.whatYouAre, /Acts: unlock\./)
    assert.equal(voiced.voice, null)
    const [tool] = extraToolsFor('s1')
    assert.equal(tool?.name, 'act_as_self')
    assert.deepEqual(actEnum(tool!), ['unlock'])
    const views: string[] = []
    await tool!.execute({ act: 'unlock' }, { viewEvents: (events: { kind: string }[]) => views.push(...events.map((e) => e.kind)) } as never)
    assert.equal(sideOf(world, { placed: at }).entity.comp(Lockable)!.isLocked(), false)
    assert.ok(views.includes('narrate'))
    const [next] = extraToolsFor('s1')
    assert.deepEqual(actEnum(next!), ['lock'])
  })

  it('refuses an act it does not offer', async () => {
    const [tool] = extraToolsFor('s1')
    await assert.rejects(tool!.execute({ act: 'explode' }, {} as never))
  })

  it('stops voicing when the chat talks to nobody in particular', () => {
    voiceThing({ session: 's1', world, at: null, speakerSheet: null })
    assert.equal(extraToolsFor('s1').length, 0)
  })

  it('becomes a character that keeps its pieces and speaks through its sheet', () => {
    const sheet = promoteToSheet(world, { placed: at })
    assert.match(sheet.title, /large.gate/i)
    assert.equal(sheet.faction ?? null, null)
    assert.doesNotMatch(Object.values(sheet.values).join(' '), /Gatehouse|Bandits|Lockable/)
    const live = sideOf(world, { placed: at }).entity
    assert.equal(live.comp(Mind)!.persona, sheet.id)
    assert.ok(live.comp(Lockable))
    assert.equal(voiceThing({ session: 's2', world, at, speakerSheet: null }).voice, sheet.id)
    assert.throws(() => promoteToSheet(world, { placed: at }), /already speaks/)
  })

  it('Play menus show the thing as it is in the save', () => {
    const object = { id: 'gate', name: 'Large Gate' }
    const verbs = (save: Parameters<typeof piecesInPlay>[2]) => piecesInPlay(object, map, save, cat).flatMap((c) => c.affordances()).map((v) => v.id)
    assert.throws(() => verbs(null), /no save/)
    assert.ok(!verbs(saves.currentOrNull(world)).includes('uplift'))
    const live = piecesInPlay(object, map, saves.currentOrNull(world), cat)
    assert.equal(live.find((c): c is InstanceType<typeof Lockable> => c instanceof Lockable)!.isLocked(), false)
  })
})
