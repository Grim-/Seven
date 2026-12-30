import './support/viteGlob'
import { after, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-map-weather-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

await import('../src/shared/game/defs')
const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
const { writeMapRef } = await import('../src/shared/mapGen/mapRef')
const { atmosphereAt, weatherAt } = await import('../src/shared/game/mapWeather')
const { cleanSave } = await import('../src/shared/game/save')
const { cleanWorldMutation } = await import('../src/shared/game/mutations')
await import('../src/modules/game/blueprints')
const { maps } = await import('../src/engine/maps/store')
const { worlds } = await import('../src/engine/worlds/store')
const { saves } = await import('../src/engine/worlds/saves')
const { applyWorldMutations } = await import('../src/engine/worlds/mutations')
const { weatherAround } = await import('../src/engine/worlds/weather')
const { runLogicBoardLive } = await import('../src/engine/logicBoards/runner')
const { saveSheet } = await import('../src/engine/library/sheets')
const { startRun } = await import('../src/engine/storyboards/runner')
const { addMap } = await import('./support/addMap')
const { board } = await import('./support/logicBoard')

type Graph = ReturnType<typeof board>
type Story = import('../src/shared/game/storyboards').Storyboard

const street = completeMapLayer('Street', 16, 16)
const cellar = completeMapLayer('Cellar', 16, 16)
const world = worlds.create('Vale').id
const TOWN = (await addMap(world, maps.create('Town', { tile: { w: 32, h: 32 }, layers: [street, cellar] }).id))!
const PASS = (await addMap(world, maps.create('Pass', { tile: { w: 32, h: 32 }, layers: [completeMapLayer('Snowfield', 16, 16)] }).id))!
const blueprint = maps.create('Unplaced', { tile: { w: 32, h: 32 }, layers: [completeMapLayer('Ground', 16, 16)] }).id
const elsewhere = worlds.create('Other').id
const hero = saveSheet({ id: null, title: 'Mira', fields: [], values: {} }).id
saves.create(world, 'Run', false)

const now = () => saves.currentOrNull(world)!
const refTo = (map: string, inside?: string) => writeMapRef({ kind: 'world', world, map, ...(inside ? { inside } : {}) })
const run = (b: Graph, more: object = {}) =>
  runLogicBoardLive({
    worldId: world,
    boardId: 'b',
    board: { edges: b.edges, nodes: b.nodes.map((n) => ({ ...n, title: n.id, data: n.params })), id: 'b', title: 'Sky', worldId: world, boardKind: 'logic', trigger: {} } as unknown as Story,
    triggererId: hero,
    ...more
  })
const doing = (kind: string, params: Record<string, unknown> = {}) => board({ root: ['logic_root'], act: [kind, params] }, ['root.exec>act.exec'])
const set = (weather: string, params: Record<string, unknown> = {}) => doing('logic_set_map_weather', { 'inline:weather': weather, ...params })
const at = (map: string, layer?: string) => weatherAt(now(), { map, layer })
const issues = (res: { issues: { message: string }[] }) => res.issues.map((i) => i.message)
const standIn = (map: string, layer: string) => saves.change(now().id, (s) => ({ ...s, stand: { [map]: { [hero]: { layer, at: { x: 32, y: 32 } } } } }))

beforeEach(() => {
  const { atmosphere: _world, mapAtmospheres: _maps, ...rest } = now()
  saves.write({ ...rest, party: [hero], stand: {} })
  worlds.setMainMap(world, TOWN)
})
after(() => fs.rmSync(home, { recursive: true, force: true }))

test('Target Map changes that map and no other', async () => {
  assert.deepEqual(issues(await run(set('snow', { 'inline:targetMap': refTo(PASS), 'inline:mood': 'frost' }))), [])
  assert.equal(at(PASS), 'snow')
  assert.equal(atmosphereAt(now(), { map: PASS })?.moodPreset, 'frost')
  assert.equal(at(TOWN), 'clear')
  assert.equal(now().atmosphere, undefined, 'the World’s weather is left alone')
})

test('with no Target Map it changes the map the board runs on, else the main map, never the player’s', async () => {
  standIn(PASS, 'anywhere')
  await run(set('rain'))
  assert.deepEqual([at(TOWN), at(PASS)], ['rain', 'clear'])
  await run(set('fog'), { activeMapRef: refTo(PASS) })
  assert.deepEqual([at(TOWN), at(PASS)], ['rain', 'fog'])
})

test('Whole World reaches every map without its own, and clear skies of its own stay clear', async () => {
  await run(set('clear', { 'inline:targetMap': refTo(TOWN) }))
  await run(set('storm', { 'inline:targetMap': refTo(TOWN), 'inline:wholeWorld': 1 }))
  assert.deepEqual([at(TOWN), at(PASS)], ['clear', 'storm'])
})

test('Follow World Weather gives a map the World’s weather again', async () => {
  await run(set('storm', { 'inline:wholeWorld': 1 }))
  await run(set('snow', { 'inline:targetMap': refTo(PASS) }))
  assert.equal(at(PASS), 'snow')
  assert.deepEqual(issues(await run(doing('logic_follow_world_weather', { 'inline:targetMap': refTo(PASS) }))), [])
  assert.equal(at(PASS), 'storm')
})

test('a map inside a map can have its own weather', async () => {
  await run(set('rain', { 'inline:targetMap': refTo(TOWN) }))
  await run(set('fog', { 'inline:targetMap': refTo(TOWN, cellar.id) }))
  assert.deepEqual([at(TOWN, street.id), at(TOWN, cellar.id)], ['rain', 'fog'])
  await run(doing('logic_follow_world_weather', { 'inline:targetMap': refTo(TOWN, cellar.id) }))
  assert.deepEqual([at(TOWN, street.id), at(TOWN, cellar.id)], ['rain', 'rain'])
})

test('a map that is not in this World is said, and nothing changes', async () => {
  for (const ref of [refTo('nowhere'), writeMapRef({ kind: 'blueprint', map: blueprint }), writeMapRef({ kind: 'world', world: elsewhere, map: TOWN }), refTo(TOWN, 'attic')])
    assert.equal(issues(await run(set('snow', { 'inline:targetMap': ref }))).length, 1, ref)
  assert.equal(now().mapAtmospheres, undefined)
  assert.equal(now().atmosphere, undefined)
})

test('World Time & Weather reads the map it is given, else the one the board runs on', async () => {
  await run(set('snow', { 'inline:targetMap': refTo(PASS) }))
  const read = (params: Record<string, unknown>) =>
    board({ root: ['logic_root'], time: ['logic_get_world_time', params], keep: ['logic_set_flag', { 'inline:key': 'sky' }] }, ['root.exec>keep.exec', 'time.weather>keep.value'])
  assert.deepEqual(issues(await run(read({ 'inline:map': refTo(PASS) }))), [])
  assert.equal(now().flags.sky, 'snow')
  await run(read({}))
  assert.equal(now().flags.sky, 'clear')
})

test('Run Map Graph sets the weather of the map it changes', async () => {
  const res = await run(doing('logic_run_map_graph', { 'inline:targetMap': refTo(PASS), 'inline:graph': 'builtin:mutate:cold-front', 'inline:weatherOverride': 'snow' }))
  assert.deepEqual(issues(res), [])
  assert.deepEqual([at(PASS), at(TOWN)], ['snow', 'clear'])
})

test('Storyboards and their checks go by where the character stands', async () => {
  await run(set('snow', { 'inline:targetMap': refTo(PASS) }))
  standIn(TOWN, street.id)
  assert.equal(weatherAround(world, now(), hero), 'clear')
  standIn(PASS, 'anywhere')
  assert.equal(weatherAround(world, now(), hero), 'snow')

  const check = {
    id: 'check',
    worldId: world,
    title: 'Snowing?',
    boardKind: 'storyboard',
    trigger: { on: 'manual' },
    entryNodeId: 'ask',
    nodes: [
      { id: 'ask', kind: 'time_weather_check', title: '', x: 0, y: 0, data: { dayPhase: '', weather: 'snow' } },
      { id: 'yes', kind: 'set_var', title: '', x: 0, y: 0, data: { varName: 'saw', varOp: 'set', varValue: 'snow' } }
    ],
    edges: [{ id: 'e', fromNodeId: 'ask', fromPort: 'true', toNodeId: 'yes', toPort: 'in' }]
  } as unknown as Story
  await startRun({ world, board: check, caller: { actorSheet: hero } as never })
  assert.equal(now().flags.saw, 'snow')
})

test('effects a map has are kept with it, and a save written before this still has its one weather', () => {
  const rain = { kind: 'set_atmosphere' as const, weather: 'rain', effects: [{ id: 'fog_bank', intensity: 0.5 }] }
  applyWorldMutations(world, [{ ...rain, mapId: PASS }, { kind: 'set_atmosphere', mapId: PASS, weather: 'snow', effects: [{ id: 'embers', intensity: 0.5 }] }])
  const kept = cleanSave(JSON.parse(JSON.stringify(now())), now().id)
  assert.deepEqual(atmosphereAt(kept, { map: PASS })?.effects?.map((e) => e.id), ['fog_bank', 'embers'])
  assert.equal(atmosphereAt(kept, { map: TOWN }), null)

  const { mapAtmospheres: _none, ...before } = now()
  const old = cleanSave({ ...before, atmosphere: { weather: 'ash' } }, now().id)
  assert.deepEqual([weatherAt(old, { map: TOWN }), weatherAt(old, { map: PASS }), weatherAt(old, null)], ['ash', 'ash', 'ash'])
})

test('a stored mutation keeps its map, and one without a map cannot take the World’s weather away', () => {
  assert.deepEqual(cleanWorldMutation({ kind: 'set_atmosphere', mapId: PASS, mapLayer: 'x', followWorld: true, weather: 'rain' }), { kind: 'set_atmosphere', mapId: PASS, mapLayer: 'x', followWorld: true, weather: 'rain' })
  assert.deepEqual(cleanWorldMutation({ kind: 'set_atmosphere', followWorld: true, weather: 'rain' }), { kind: 'set_atmosphere', weather: 'rain' })
})
