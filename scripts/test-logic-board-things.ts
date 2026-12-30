import './support/viteGlob'
import { after, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { LogicNodeIO } from '../src/shared/extensions/logicBoards/nodes'
import type { ComponentDef } from '../src/shared/game/core'
import type { GameSave } from '../src/shared/game/save'
import type { GraphValue } from '../src/shared/graphTypes'
import type { MapLayerData } from '../src/shared/maps'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-board-things-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

const { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode } = await import('../src/shared/extensions/logicBoards/nodes')
const { placedKey } = await import('../src/shared/effects')
const { Body, Tags } = await import('../src/shared/game/components')
const { writeMapRef } = await import('../src/shared/mapGen/mapRef')
const { newObject, withChildren } = await import('../src/shared/maps')
const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
const { maps } = await import('../src/engine/maps/store')
const { worlds } = await import('../src/engine/worlds/store')
const { saves } = await import('../src/engine/worlds/saves')
// What is on a map someone stands on lives in the save.
await import('../src/engine/worlds/placedSpawn')
const { worldActors } = await import('../src/engine/worlds/members')
const { createNewWorldSave } = await import('../src/engine/worlds/party')
const { runLogicBoardLive } = await import('../src/engine/logicBoards/runner')
const { setPlaySink } = await import('../src/engine/worlds/playScreen')
const { saveSheet, setGame } = await import('../src/engine/library/sheets')
const { defaultCharacterGameRecord } = await import('../src/engine/worlds/defaultGame')
const { addMap } = await import('./support/addMap')
const { board } = await import('./support/logicBoard')

const TILE = 32
const seen: Record<string, GraphValue | null> = {}

/** Keeps every value wired into it, by its own node id and the port. */
class SeeNode extends LogicNodeDef {
  readonly id = 'test_see'
  readonly label = 'See'
  readonly groupId = 'logic'
  readonly description = 'Keeps what it reads.'
  readonly inputs = [execIn(), dataIn('thing', 'Thing', 'entity', { optional: true }), dataIn('map', 'Map', 'mapRef', { optional: true }), dataIn('at', 'At', 'vec2', { optional: true })]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    for (const port of ['thing', 'map', 'at']) seen[`${io.nodeId}.${port}`] = io.input(port)
    io.fire('next')
  }
}
registerLogicNode(new SeeNode(), 'test')

const field = completeMapLayer('Field', 24, 24)
const depths = completeMapLayer('Depths', 24, 24)
const comps = (...list: ComponentDef[]) => list
const lever = { ...newObject('Lever', 'lever.png', { w: TILE, h: TILE }, { x: 4 * TILE, y: 6 * TILE }), comps: comps({ type: Tags.type, values: ['mechanism'] }) }
const crate = { ...newObject('Crate', 'crate.png', { w: TILE, h: TILE }, { x: 8 * TILE, y: 6 * TILE }), comps: comps({ type: Body.type, base: { health: 20 } }) }
const rock = newObject('Rock', 'rock.png', { w: TILE, h: TILE }, { x: 1 * TILE, y: 1 * TILE })
const meadow = maps.create('Meadow', { tile: { w: TILE, h: TILE }, layers: [withChildren(field, [...field.layers, lever, crate, rock]) as MapLayerData] })
const cave = maps.create('Cave', { tile: { w: TILE, h: TILE }, layers: [depths] })
const world = worlds.create('Vale').id
const MEADOW = (await addMap(world, meadow.id))!
const CAVE = (await addMap(world, cave.id))!

const hero = saveSheet({ id: null, title: 'Mira', fields: [], values: {} }).id
setGame(hero, defaultCharacterGameRecord('Mira'))
const plain = saveSheet({ id: null, title: 'Old Tam', fields: [], values: {} }).id
saves.create(world, 'Run', false)
const now = (): GameSave => saves.currentOrNull(world)!
const LEVER = placedKey({ map: MEADOW, id: lever.id })
const CRATE = placedKey({ map: MEADOW, id: crate.id })
const refTo = (map: string, inside?: string) => writeMapRef({ kind: 'world', world, map, ...(inside ? { inside } : {}) })
const run = (b: ReturnType<typeof board>, req: Partial<Parameters<typeof runLogicBoardLive>[0]> = {}) =>
  runLogicBoardLive({ worldId: world, boardId: 'b', board: { edges: b.edges, nodes: b.nodes.map((n) => ({ ...n, title: n.id, data: n.params })), id: 'b', title: 'Board', worldId: world } as never, triggererId: hero, ...req })
const mapSeen = (key: string) => {
  const value = seen[key]
  return value?.kind === 'ref' ? value.id : null
}
const tileSeen = (key: string) => {
  const value = seen[key]
  return value?.kind === 'number' ? value.lanes.slice(0, 2) : null
}
const thingSeen = (key: string) => {
  const value = seen[key]
  return value?.kind === 'entity' ? value : null
}

beforeEach(() => {
  for (const key of Object.keys(seen)) delete seen[key]
  worlds.setMainMap(world, MEADOW)
  saves.write({
    ...now(),
    party: [hero],
    stand: { [CAVE]: { [hero]: { layer: depths.id, at: { x: 3 * TILE, y: 5 * TILE } } }, [MEADOW]: { [plain]: { layer: field.id, at: { x: 2 * TILE, y: 2 * TILE } } } }
  })
})
after(() => fs.rmSync(home, { recursive: true, force: true }))

test('every world with a map has a main map: the first added, until another is picked or it goes', async () => {
  const other = worlds.create('Isles').id
  assert.equal(worlds.meta(other).mainMap, null)
  const first = (await addMap(other, meadow.id))!
  const second = (await addMap(other, cave.id))!
  assert.equal(worlds.meta(other).mainMap, first)
  worlds.setLaunch(other, { startingMap: second })
  assert.equal(worlds.meta(other).mainMap, first, 'where adventures start does not move it')
  assert.equal(worlds.setMainMap(other, second).mainMap, second)
  assert.throws(() => worlds.setMainMap(other, 'nowhere'), /has no map nowhere/)
  worlds.dropMap(other, second)
  assert.equal(worlds.meta(other).mainMap, first)
})

test('a world that never had a main map written down uses its starting map, else its first', async () => {
  const old = worlds.create('Old').id
  const first = (await addMap(old, meadow.id))!
  const second = (await addMap(old, cave.id))!
  const file = path.join(worlds.folder(old), 'manifest.json')
  const { mainMap: _none, ...manifest } = JSON.parse(fs.readFileSync(file, 'utf8'))
  fs.writeFileSync(file, JSON.stringify(manifest))
  assert.equal(worlds.meta(old).mainMap, first)
  worlds.setLaunch(old, { startingMap: second })
  assert.equal(worlds.meta(old).mainMap, second)
})

test('a world whose map list is damaged is still listed, and so is every other', async () => {
  const hurt = worlds.create('Hurt').id
  await addMap(hurt, meadow.id)
  const file = path.join(worlds.folder(hurt), 'maps.json')
  const kept = fs.readFileSync(file, 'utf8')
  const list = JSON.parse(kept)
  fs.writeFileSync(file, JSON.stringify({ ...list, maps: [...list.maps, list.maps[0]] }))
  const listed = worlds.list()
  assert.equal(listed.find((w) => w.id === hurt)?.mainMap, null)
  assert.ok(listed.some((w) => w.id === world && w.mainMap))
  assert.throws(() => worlds.mainMap(hurt), /used twice|duplicate/)
  fs.writeFileSync(file, kept)
})

test('a new save with no starting map starts on the main map', async () => {
  const fresh = worlds.create('Fresh').id
  await addMap(fresh, meadow.id)
  const second = (await addMap(fresh, cave.id))!
  worlds.setMainMap(fresh, second)
  const save = createNewWorldSave(fresh, 'Start', { player: hero })
  assert.deepEqual(Object.keys(save.stand).filter((map) => hero in save.stand[map]), [second])
})

test('with no map set a board uses the main map, not the one the player is on', async () => {
  const b = board({ root: ['logic_root'], see: ['test_see'], move: ['logic_move_entity', { 'inline:position': [7, 9] }] }, ['root.exec>see.exec', 'root.activeMap>see.map', 'see.next>move.exec', 'root.triggerer>move.target'])
  await run(b)
  assert.equal(mapSeen('see.map'), refTo(MEADOW))
  assert.ok(now().stand[MEADOW][hero], 'moved on the main map though the player was in the cave')
  worlds.setMainMap(world, CAVE)
  await run(b)
  assert.equal(mapSeen('see.map'), refTo(CAVE))
})

test('the player, a character and the triggerer each give the map they are on', async () => {
  const b = board(
    { root: ['logic_root'], player: ['logic_get_player'], info: ['logic_get_entity_info'], a: ['test_see'], b: ['test_see'], move: ['logic_move_entity', { 'inline:position': [7, 9] }] },
    ['root.exec>a.exec', 'player.map>a.map', 'player.entity>a.thing', 'a.next>b.exec', 'root.triggerer>info.target', 'info.map>b.map', 'info.position>b.at', 'b.next>move.exec', 'root.triggerer>move.target', 'player.map>move.map']
  )
  await run(b)
  assert.equal(mapSeen('a.map'), refTo(CAVE, depths.id))
  assert.equal(thingSeen('a.thing')?.map, refTo(CAVE, depths.id))
  assert.equal(mapSeen('b.map'), refTo(CAVE, depths.id))
  assert.deepEqual(tileSeen('b.at'), [3, 5])
  assert.deepEqual(now().stand[CAVE][hero]?.at, { x: 7 * TILE, y: 9 * TILE }, 'wired in, the board acts on the player’s map')
})

test('a placed object is a target like anyone else', async () => {
  const b = board(
    { root: ['logic_root'], see: ['test_see'], tag: ['logic_has_tag', { 'inline:tag': 'mechanism' }], comp: ['logic_has_component', { 'inline:component': Body.type }], tagged: ['test_see'], bodied: ['test_see'] },
    ['root.exec>see.exec', 'root.source>see.thing', 'see.next>tag.exec', 'root.source>tag.thing', 'tag.yes>tagged.exec', 'see.next>comp.exec', 'root.source>comp.target', 'comp.yes>bodied.exec']
  )
  await run(b, { sourceId: LEVER })
  const found = thingSeen('see.thing')!
  assert.equal(found.name, 'Lever')
  assert.equal(found.map, refTo(MEADOW, field.id))
  assert.deepEqual(found.position, [4.5, 6.5])
  assert.equal(found.hp, undefined, 'a lever has no health, so none is made up')
  assert.ok('tagged.thing' in seen && !('bodied.thing' in seen))
  await run(b, { sourceId: CRATE })
  const crated = thingSeen('see.thing')!
  assert.equal(typeof crated.maxHp, 'number')
  assert.ok('bodied.thing' in seen)
})

test('whoever sets it off needs no game data, and it runs from an unknown source too', async () => {
  const b = board({ root: ['logic_root'], see: ['test_see'] }, ['root.exec>see.exec', 'root.triggerer>see.thing'])
  await run(b, { triggererId: plain, sourceId: 'gone' })
  assert.equal(thingSeen('see.thing')?.name, 'old_tam')
  assert.equal(thingSeen('see.thing')?.hp, undefined)
})

test('positions in a board are tiles, whatever sent them', async () => {
  const b = board({ root: ['logic_root'], see: ['test_see'], fx: ['logic_play_vfx', { 'inline:prefab': 'spark' }] }, ['root.exec>see.exec', 'root.position>see.at', 'see.next>fx.exec', 'root.position>fx.position'])
  const played: { event: string; payload: unknown }[] = []
  setPlaySink((event, payload) => played.push({ event, payload }))
  await run(b, { position: [160, 64] })
  assert.deepEqual(tileSeen('see.at'), [5, 2])
  assert.equal(played.length, 1)
  const { event, payload } = played[0] as { event: string; payload: { position: [number, number]; map: string } }
  assert.equal(event, 'play.vfx')
  assert.deepEqual(payload.position, [160, 64], 'and pixels again on the way out')
  assert.equal(payload.map, MEADOW, 'on a map named by its id')
  await run(b, { sourceId: LEVER })
  assert.deepEqual(tileSeen('see.at'), [4.5, 6.5], 'with none given, where the source is')
  await run(b)
  assert.deepEqual(tileSeen('see.at'), [0, 0], 'someone on another map gives no tile of this one')
})

test('moving something that does not walk says so and the board goes on', async () => {
  const b = board({ root: ['logic_root'], move: ['logic_move_entity', { 'inline:position': [1, 1] }], see: ['test_see'] }, ['root.exec>move.exec', 'root.source>move.target', 'move.next>see.exec'])
  const { appliedLog } = await run(b, { sourceId: LEVER })
  assert.ok(appliedLog.some((line) => /did not go/.test(line)), appliedLog.join('\n'))
  assert.ok('see.thing' in seen)
})

test('the entity picker offers people and the things with pieces, by map', () => {
  const listed = worldActors(world)
  assert.deepEqual(
    listed.filter((a) => a.mapName).map((a) => [a.id, a.name, a.what, a.mapName]),
    [[LEVER, 'Lever', 'Object', 'Meadow'], [CRATE, 'Crate', 'Object', 'Meadow']],
    'a rock with no pieces is not offered'
  )
})
