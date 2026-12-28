import './support/viteGlob'
import { after, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { DestinationRecord } from '../src/shared/game/crossing'
import type { PlaceDoor } from '../src/shared/game/geography'
import type { GameSave } from '../src/shared/game/save'
import type { BeforeCrossPayload } from '../src/shared/game/signals/payloads/BeforeCrossPayload'
import type { MapLayerData } from '../src/shared/maps'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-crossing-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

const { newObject, withChildren } = await import('../src/shared/maps')
const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
const { InteractionPoint, interactionPoint } = await import('../src/shared/game/components/InteractionPoint')
const { PLACE_TYPE_KEY } = await import('../src/shared/world')
const { cleanDestination, destinationClasses, repointDestination, visitOf } = await import('../src/shared/game/crossing')
const { OnBeforeCross } = await import('../src/shared/game/signals/crossing/OnBeforeCross')
const { OnArrive } = await import('../src/shared/game/signals/crossing/OnArrive')
const { OnCross } = await import('../src/shared/game/signals/crossing/OnCross')
const { maps } = await import('../src/engine/maps/store')
const { worlds } = await import('../src/engine/worlds/store')
const { saves } = await import('../src/engine/worlds/saves')
const { crossTo, crossingEnd, crossings, dropCrossings, registerCrossingListener, takeBackCrossing } = await import('../src/engine/worlds/crossing')
const { crossAsAsked } = await import('../src/engine/worlds/crossing/request')
const { navigatePlace } = await import('../src/engine/worlds/placeNav')
const { PassagePiece } = await import('../src/shared/game/components/world/Passage')
const { runLogicBoardLive } = await import('../src/engine/logicBoards/runner')
const { saveSheet, setGame } = await import('../src/engine/library/sheets')
const { defaultCharacterGameRecord } = await import('../src/engine/worlds/defaultGame')
const { addMap } = await import('./support/addMap')

const TILE = 32
const street = completeMapLayer('Street', 24, 24)
const upper = completeMapLayer('Upper Floor', 12, 12)
const hall = completeMapLayer('Hall', 12, 12)
const vault = completeMapLayer('Vault', 12, 12)
const inn = newObject('Inn', 'inn.png', { w: TILE, h: TILE }, { x: 4 * TILE, y: 4 * TILE })
const bank = newObject('Bank', 'bank.png', { w: TILE, h: TILE }, { x: 12 * TILE, y: 4 * TILE })
const shrine = newObject('Shrine', 'shrine.png', { w: TILE, h: TILE }, { x: 8 * TILE, y: 4 * TILE })
const town = maps.create('Town', { tile: { w: TILE, h: TILE }, layers: [withChildren(street, [...street.layers, inn, bank, shrine]) as MapLayerData, upper] })
const tavern = maps.create('Tavern', { tile: { w: TILE, h: TILE }, layers: [hall] })
const strongroom = maps.create('Strongroom', { tile: { w: TILE, h: TILE }, layers: [vault] })
const world = worlds.create('Vale').id
worlds.put(world, PLACE_TYPE_KEY, 'inn', { Name: 'The Inn' }, 'template')
worlds.put(world, PLACE_TYPE_KEY, 'bank', { Name: 'The Bank' }, 'template')
for (const map of [town, tavern, strongroom]) await addMap(world, map.id)

const use = (template: string) => worlds.outlineUses(world).find((u) => u.template === template)!
const TOWN = use(town.id).map
const TAVERN = use(tavern.id).map
const VAULT = use(strongroom.id).map
const doorTo = (id: string, map: string, layer: string): PlaceDoor => ({
  id,
  label: id,
  approach: { x: 0, y: 24, type: InteractionPoint.type, action: id },
  destination: map,
  destinationLayer: layer,
  arrival: { x: 3 * TILE + 16, y: 3 * TILE + 16 },
  returnOffset: { x: 0, y: 40 }
})
const innDoor = doorTo('front', TAVERN, hall.id)
const bankDoor = doorTo('gate', VAULT, vault.id)
worlds.saveUseOnly(world, {
  ...worlds.outlineUse(world, TOWN)!,
  entrances: { inn: { object: inn.id, collision: '', doors: [innDoor] }, bank: { object: bank.id, collision: '', doors: [bankDoor] } }
})

const innCentre = { x: 4 * TILE + 16, y: 4 * TILE + 16 }
const outsideInn = interactionPoint(innCentre, [innDoor.approach], innDoor.id)
const INN: DestinationRecord = { type: 'door', place: 'inn', door: innDoor.id }
const BANK: DestinationRecord = { type: 'door', place: 'bank', door: bankDoor.id }

saves.create(world, 'Run', false)
const now = (): GameSave => saves.currentOrNull(world)!
const standsOn = (who: string): string[] => Object.keys(now().stand).filter((map) => who in now().stand[map])

const listening: (() => void)[] = []
/** Hears a crossing for the length of one test. */
const hear = (order: number, fn: (payload: BeforeCrossPayload) => void, signal: { id: string } = OnBeforeCross): void => {
  listening.push(registerCrossingListener({ id: `test-${order}`, order, hear: (news) => void (news.signal.id === signal.id && fn(news.payload as BeforeCrossPayload)) }))
}

beforeEach(() => {
  for (const stop of listening.splice(0)) stop()
  dropCrossings(world)
  saves.write({
    ...now(),
    party: ['hero', 'friend'],
    cameFrom: undefined,
    battle: undefined,
    stand: { [TOWN]: { hero: { layer: street.id, at: outsideInn }, friend: { layer: street.id, at: { x: 300, y: 500 } } } }
  })
})
after(() => fs.rmSync(home, { recursive: true, force: true }))

test('each kind of destination lands where it says', () => {
  const at = (who: string, map: string) => now().stand[map]?.[who]
  crossTo(world, { who: ['hero'], to: INN, by: 'Door' })
  assert.deepEqual(at('hero', TAVERN), { layer: hall.id, at: innDoor.arrival })
  assert.equal(visitOf(now(), 'hero')?.place, 'inn')
  crossTo(world, { who: ['hero'], to: { type: 'back' }, by: 'Door' })
  assert.deepEqual(at('hero', TOWN), { layer: street.id, at: { x: innCentre.x, y: innCentre.y + 40 } })
  assert.equal(visitOf(now(), 'hero'), null)
  crossTo(world, { who: ['hero'], to: { type: 'spot', point: { map: VAULT, layer: vault.id, at: { x: 80, y: 80 } } }, by: 'Board' })
  assert.deepEqual(at('hero', VAULT), { layer: vault.id, at: { x: 80, y: 80 } })
  crossTo(world, { who: ['hero'], to: { type: 'map', map: TAVERN }, by: 'Board' })
  assert.deepEqual(standsOn('hero'), [TAVERN])
  crossTo(world, { who: ['hero'], to: { type: 'place', place: 'bank' }, by: 'Board' })
  assert.deepEqual(standsOn('hero'), [TOWN], 'a place with a door is reached outside it')
  assert.throws(() => crossTo(world, { who: ['hero'], to: { type: 'aboard', host: 'nothing' }, by: 'Board' }))
})

test('some go in while others wait outside, and each has their own way back', () => {
  crossTo(world, { who: ['hero'], to: INN, by: 'Door' })
  assert.deepEqual([standsOn('hero'), standsOn('friend')], [[TAVERN], [TOWN]])
  assert.deepEqual(Object.keys(now().cameFrom ?? {}), ['hero'])
  crossTo(world, { who: ['friend'], to: INN, by: 'Door' })
  crossTo(world, { who: ['hero'], to: { type: 'back' }, by: 'Door' })
  assert.deepEqual([standsOn('hero'), standsOn('friend')], [[TOWN], [TAVERN]])
})

test('a listener can send them elsewhere, leave one behind or turn them back', () => {
  hear(10, (p) => p.sendTo(BANK))
  const went = crossTo(world, { who: ['hero', 'friend'], to: INN, by: 'Door' })
  assert.equal(went.state === 'crossed' && went.map, VAULT)
  assert.deepEqual([standsOn('hero'), standsOn('friend')], [[VAULT], [VAULT]])
  listening.splice(0).forEach((stop) => stop())

  crossTo(world, { who: ['hero', 'friend'], to: { type: 'back' }, by: 'Door' })
  hear(10, (p) => p.leaveBehind('friend'))
  crossTo(world, { who: ['hero', 'friend'], to: INN, by: 'Door' })
  assert.deepEqual([standsOn('hero'), standsOn('friend')], [[TAVERN], [TOWN]])
  listening.splice(0).forEach((stop) => stop())

  const before = JSON.stringify(now())
  hear(10, (p) => p.refuse('The guard shakes their head.'))
  assert.throws(() => crossTo(world, { who: ['friend'], to: INN, by: 'Door' }), /guard shakes/)
  assert.equal(JSON.stringify(now()), before, 'a refusal changes nothing')
})

test('two listeners are heard in order: a refusal ends it, otherwise the last change stands', () => {
  const heard: string[] = []
  hear(20, (p) => void (heard.push('second'), p.sendTo(BANK)))
  hear(10, (p) => void (heard.push('first'), p.sendTo({ type: 'map', map: TOWN })))
  const went = crossTo(world, { who: ['hero'], to: INN, by: 'Door' })
  assert.deepEqual(heard, ['first', 'second'])
  assert.equal(went.state === 'crossed' && went.map, VAULT)
  hear(5, (p) => p.refuse('No.'))
  heard.length = 0
  assert.throws(() => crossTo(world, { who: ['friend'], to: INN, by: 'Door' }), /No\./)
  assert.deepEqual(heard, [])
})

test('it is heard before, when they leave and when they arrive', () => {
  const heard: string[] = []
  hear(1, () => heard.push(`before:${standsOn('hero')}`))
  hear(2, () => heard.push(`cross:${standsOn('hero')}`), OnCross)
  hear(3, () => heard.push(`arrive:${standsOn('hero')}`), OnArrive)
  crossTo(world, { who: ['hero'], to: INN, by: 'Door' })
  assert.deepEqual(heard, [`before:${TOWN}`, `cross:${TAVERN}`, `arrive:${TAVERN}`])
})

test('held, they stand where they are until let go; then they go on and Play is told', async () => {
  let release = () => {}
  hear(10, (p) => void (release = p.hold()))
  const told: string[] = []
  const onEnded = (ended: { end: { state: string } }) => told.push(ended.end.state)
  crossings.on('ended', onEnded)
  const waiting = crossTo(world, { who: ['hero'], to: INN, by: 'Door' })
  assert.equal(waiting.state, 'held')
  assert.deepEqual(standsOn('hero'), [TOWN])
  const end = crossingEnd(waiting.id)!
  release()
  assert.equal((await end).state, 'crossed')
  assert.deepEqual(standsOn('hero'), [TAVERN])
  assert.deepEqual(told, ['crossed'])
  crossings.off('ended', onEnded)
})

test('walking off, going elsewhere or closing Play lets a held crossing go', async () => {
  let release = () => {}
  hear(10, (p) => void (release = p.hold()))
  const first = crossTo(world, { who: ['hero'], to: INN, by: 'Door' })
  const walkedOff = crossingEnd(first.id)!
  saves.write({ ...now(), stand: { [TOWN]: { ...now().stand[TOWN], hero: { layer: street.id, at: { x: 600, y: 600 } } } } })
  release()
  assert.equal((await walkedOff).state, 'refused')
  assert.deepEqual(standsOn('hero'), [TOWN])

  const second = crossTo(world, { who: ['hero'], to: INN, by: 'Door' })
  const replaced = crossingEnd(second.id)!
  const third = crossTo(world, { who: ['hero'], to: BANK, by: 'Door' })
  assert.equal((await replaced).state, 'refused', 'one at a time each')
  const closed = crossingEnd(third.id)!
  dropCrossings(world)
  assert.equal((await closed).state, 'refused')
  release()
  assert.deepEqual(standsOn('hero'), [TOWN])
})

test('sent round in a circle, it stops and names the way', () => {
  hear(10, (p) => p.sendTo({ ...(p.to.place === 'inn' ? BANK : INN) }))
  hear(11, (p) => p.sendTo({ ...(p.to.place === 'inn' ? BANK : INN) }))
  assert.throws(() => crossTo(world, { who: ['hero'], to: INN, by: 'Door' }), /round in a circle: The Inn, then The Bank/)
  assert.deepEqual(standsOn('hero'), [TOWN])
})

test('a failure moves nobody and says why', () => {
  const before = JSON.stringify(now())
  for (const to of [{ type: 'map', map: 'gone' }, { type: 'place', place: 'nowhere' }, { type: 'spot', point: null }, { type: 'back' }]) {
    assert.throws(() => crossTo(world, { who: ['hero', 'friend'], to, by: 'Board' }), (err: Error) => err.message.length > 0, JSON.stringify(to))
  }
  assert.throws(() => crossAsAsked({ world, to: { type: 'made-up' } }), /not somewhere anyone can go/)
  assert.equal(JSON.stringify(now()), before)
})

test('nobody is ever on two maps, wherever they are sent', () => {
  for (const to of [INN, BANK, { type: 'map', map: TOWN }, { type: 'map', map: VAULT }, { type: 'back' }] as DestinationRecord[]) {
    crossTo(world, { who: ['hero', 'friend'], to, by: 'Board' })
    for (const who of ['hero', 'friend']) assert.equal(standsOn(who).length, 1, JSON.stringify(to))
  }
})

test('taken back, everyone stands where they were; not once they have gone on', () => {
  const before = now()
  const went = crossTo(world, { who: ['hero', 'friend'], to: INN, by: 'Door' })
  takeBackCrossing(world, went.id)
  assert.deepEqual([now().stand[TOWN], now().cameFrom], [before.stand[TOWN], before.cameFrom])
  assert.throws(() => takeBackCrossing(world, went.id), /no longer be taken back/)
  const again = crossTo(world, { who: ['hero'], to: INN, by: 'Door' })
  crossTo(world, { who: ['hero'], to: BANK, by: 'Door' })
  assert.throws(() => takeBackCrossing(world, again.id), /gone somewhere else/)
})

test('Play goes in by the door it stands at, and out the way it came', () => {
  assert.throws(() => navigatePlace({ world, placeKey: 'bank', doorId: bankDoor.id }), /Move to gate/)
  assert.throws(() => navigatePlace({ world, placeKey: 'bank' }), /Move to gate/)
  // Calling navigatePlace without doorId resolves the unambiguous door the leader stands at
  const implicit = navigatePlace({ world, placeKey: 'inn' })
  assert.deepEqual([implicit.mode, implicit.mapId], ['map', TAVERN])
  assert.equal(navigatePlace({ world, placeKey: 'inn', leave: true }).mapId, TOWN)
  // Explicit doorId also enters when standing at the door's approach
  saves.write({ ...now(), stand: { ...now().stand, [TOWN]: { ...now().stand[TOWN], hero: { layer: street.id, at: outsideInn } } } })
  const into = navigatePlace({ world, placeKey: 'inn', doorId: innDoor.id })
  assert.deepEqual([into.mode, into.mapId], ['map', TAVERN])
  assert.deepEqual([standsOn('hero'), standsOn('friend')], [[TAVERN], [TAVERN]])
  assert.equal(navigatePlace({ world, placeKey: 'inn', leave: true }).mapId, TOWN)
})

test('a Place bound to a map object without interior map doors enters its visual scene (and still notifies its entrance object), or follows its PlaceMapPortal', () => {
  const townUse = worlds.outlineUse(world, TOWN)!
  worlds.put(world, PLACE_TYPE_KEY, 'shrine', { Name: 'Sun Shrine' }, 'template')
  worlds.saveUseOnly(world, {
    ...townUse,
    entrances: {
      ...townUse.entrances,
      shrine: { object: shrine.id, collision: 'when_allowed', doors: [] }
    }
  })

  const heardThings: unknown[] = []
  listening.push(
    registerCrossingListener({
      id: 'test-shrine-thing',
      order: 5,
      hear: (news) => {
        if (news.signal.id === OnBeforeCross.id) heardThings.push(news.thing)
      }
    })
  )

  const enteredScene = navigatePlace({ world, placeKey: 'shrine' })
  assert.equal(enteredScene.mode, 'scene')
  assert.equal(enteredScene.mapId, null)
  assert.equal(enteredScene.placeKey, 'shrine')
  assert.deepEqual(standsOn('hero'), [TOWN], 'party remains standing outside the shrine on the exterior map')
  assert.deepEqual(heardThings, [{ map: TOWN, id: shrine.id }], 'bound entrance object hears OnBeforeCross even without interior map doors')

  // A listener or lock on the entrance object can refuse entry into the visual scene
  hear(6, (p) => p.refuse('The shrine doors are sealed.'))
  assert.throws(() => navigatePlace({ world, placeKey: 'shrine' }), /shrine doors are sealed/)
  listening.splice(0).forEach((stop) => stop())

  // Giving the Place a PlaceMapPortal transitions the party onto that portal map instead
  worlds.put(
    world,
    PLACE_TYPE_KEY,
    'shrine',
    { Name: 'Sun Shrine', Comps: JSON.stringify([{ type: 'place.map_portal', targetMapId: VAULT, travelMinutes: 10 }]) },
    'template'
  )
  const portaled = navigatePlace({ world, placeKey: 'shrine' })
  assert.equal(portaled.mode, 'map')
  assert.equal(portaled.mapId, VAULT)
  assert.equal(portaled.travelMinutes, 10)
  assert.deepEqual(standsOn('hero'), [VAULT])

  // Clean up shrine entrance binding for subsequent tests
  worlds.saveUseOnly(world, townUse)
})

test('a Logic Board sends someone to a wired or set destination', async () => {
  const board = {
    id: 'send',
    title: 'Send',
    worldId: world,
    nodes: [
      { id: 'root', kind: 'logic_root', title: 'Root', position: { x: 0, y: 0 }, data: {} },
      { id: 'move', kind: 'logic_move_entity', title: 'Move', position: { x: 200, y: 0 }, data: { 'inline:destination': INN } }
    ],
    edges: [
      { id: 'e1', fromNodeId: 'root', fromPort: 'exec', toNodeId: 'move', toPort: 'exec' },
      { id: 'e2', fromNodeId: 'root', fromPort: 'triggerer', toNodeId: 'move', toPort: 'target' }
    ]
  }
  const { id } = saveSheet({ id: null, title: 'Scout', fields: [], values: {} })
  setGame(id, defaultCharacterGameRecord('Scout'))
  saves.write({ ...now(), stand: { [TOWN]: { ...now().stand[TOWN], [id]: { layer: street.id, at: { x: 400, y: 600 } } } } })
  const send = () => runLogicBoardLive({ worldId: world, boardId: board.id, board: board as never, triggererId: id })
  await send()
  assert.deepEqual(standsOn(id), [TAVERN])

  crossTo(world, { who: [id], to: { type: 'back' }, by: 'Door' })
  hear(10, (p) => p.refuse('Barred.'))
  const refused = await send()
  assert.ok(refused.appliedLog.some((line) => /did not go: Barred\./.test(line)), 'being turned back is an answer, not a failure of the board')
  assert.deepEqual(standsOn(id), [TOWN])
})

test('a destination is kept whole, and its map follows when maps are given new ids', () => {
  assert.deepEqual(cleanDestination(JSON.parse(JSON.stringify(INN))), INN)
  assert.equal(cleanDestination({ type: 'made-up' }), null)
  assert.equal(new Set(destinationClasses().map((c) => c.type)).size, 6)
  const to = cleanDestination({ type: 'map', map: 'old' })!
  assert.equal(repointDestination(to, (id, kind) => (kind === 'map' && id === 'old' ? 'new' : id)).map, 'new')
  assert.equal(repointDestination(to, (id) => id), to)
  const spot = cleanDestination({ type: 'spot', point: { map: 'old', layer: 'l', at: { x: 1, y: 2 } } })!
  assert.equal((repointDestination(spot, () => 'new').point as { map: string }).map, 'new')
})

test('PassagePiece unifies same-map layers, cross-map spots, visual scenes, and flag gates', () => {
  const ctx = { use: (map: string) => worlds.outlineUse(world, map) }

  // 1. Direct left-click on a Place Door works without walk-up when direct=true
  const directInto = navigatePlace({ world, placeKey: 'bank', doorId: bankDoor.id, direct: true })
  assert.deepEqual([directInto.mode, directInto.mapId], ['map', VAULT])
  assert.equal(navigatePlace({ world, placeKey: 'bank', leave: true }).mapId, TOWN)

  // 2. Same-map layer-to-layer passage (e.g. Floor 1 -> Floor 2 stairs)
  const stairs = new PassagePiece({
    mode: 'layer',
    layer: upper.id,
    arrivalX: 96,
    arrivalY: 128,
    label: 'Climb to Upper Floor'
  })
  const layerDest = stairs.destination(ctx, TOWN)
  assert.deepEqual(layerDest, { type: 'spot', point: { map: TOWN, layer: upper.id, at: { x: 96, y: 128 } } })
  crossTo(world, { who: ['hero', 'friend'], to: layerDest!, by: stairs.actionLabel })
  assert.deepEqual(now().stand[TOWN]?.hero, { layer: upper.id, at: { x: 96, y: 128 } })

  // 3. Cross-map exact spot passage + flag lock
  const portal = new PassagePiece({
    mode: 'map',
    map: TAVERN,
    layer: hall.id,
    arrivalX: 64,
    arrivalY: 64,
    requiredFlag: 'has_key',
    lockedMessage: 'Requires the brass key.'
  })
  assert.equal(portal.sealedFor({}), 'Requires the brass key.')
  assert.equal(portal.sealedFor({ has_key: true }), null)
  assert.equal(portal.affordances()[0]?.id, 'world.travel')
  const mapDest = portal.destination(ctx, TOWN)
  assert.deepEqual(mapDest, { type: 'spot', point: { map: TAVERN, layer: hall.id, at: { x: 64, y: 64 } } })

  // 4. Visual Scene passage
  const scenePassage = new PassagePiece({ mode: 'scene', place: 'inn', label: 'Enter Tavern Scene' })
  assert.deepEqual(scenePassage.destination(ctx, TOWN), { type: 'place', place: 'inn' })
})
