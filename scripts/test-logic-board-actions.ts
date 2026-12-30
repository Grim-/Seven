import './support/viteGlob'
import { after, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { CreatureSpawner, MapLayerData } from '../src/shared/maps'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-board-actions-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

await import('../src/shared/game/defs')
const { Body, Buffs, Inventory } = await import('../src/shared/game/components')
const { GameEntity } = await import('../src/shared/game/core')
const { effectTargetKey, placedKey, thingRefOf } = await import('../src/shared/effects')
const { newObject, withChildren } = await import('../src/shared/maps')
const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
const { gameDefs } = await import('../src/modules/game/store')
await import('../src/modules/game/blueprints')
const { gameCatalog } = await import('../src/modules/game/characters')
const { maps } = await import('../src/engine/maps/store')
const { worlds } = await import('../src/engine/worlds/store')
const { saves } = await import('../src/engine/worlds/saves')
await import('../src/engine/worlds/placedSpawn')
const { runLogicBoardLive } = await import('../src/engine/logicBoards/runner')
const { setPlaySink } = await import('../src/engine/worlds/playScreen')
const { storyboards } = await import('../src/engine/worlds/storyboards')
const { factions } = await import('../src/engine/factions/store')
const { almanacs } = await import('../src/engine/almanac/store')
const { lootTablesStore } = await import('../src/engine/lootTables/store')
const { getSheet, saveSheet, setGame } = await import('../src/engine/library/sheets')
const { defaultCharacterGameRecord } = await import('../src/engine/worlds/defaultGame')
const { runEffects } = await import('../src/engine/effects/run')
const { pieceNodeId } = await import('../src/shared/game/logicBoards/nodes/pieceNodes')
const { addMap } = await import('./support/addMap')
const { board, probed } = await import('./support/logicBoard')

type Graph = ReturnType<typeof board>
type Story = import('../src/shared/game/storyboards').Storyboard

const TILE = 32
gameDefs.save('game_creature', { id: 'wolf', name: 'Wolf', values: { components: [{ type: Body.type, base: { health: 12, dex: 12 } }] } }, null)
gameDefs.save('game_creature', { id: 'raider', name: 'Raider', values: { components: [{ type: Body.type, base: { health: 12, dex: 12 } }, { type: Inventory.type }] } }, null)
gameDefs.save('game_item', { id: 'coin_pouch', name: 'Coin Pouch', values: { maxStack: 99 } }, null)
gameDefs.save('game_buff', { id: 'chilled', name: 'Chilled', values: { duration: 60, maxStacks: 5 } }, null)
lootTablesStore.save({ id: 'purse', name: 'Purse', guaranteed: { gold: '7', items: [{ itemId: 'coin_pouch', quantity: '2' }] }, entries: [] })
lootTablesStore.save({ id: 'hoard', name: 'Hoard', guaranteed: { gold: '1d1000', items: [] }, entries: [] })

const field = completeMapLayer('Field', 24, 24)
const crate = { ...newObject('Crate', 'crate.png', { w: TILE, h: TILE }, { x: 8 * TILE, y: 6 * TILE }), comps: [{ type: Body.type, base: { health: 20 } }] }
const sign = { ...newObject('Sign', 'sign.png', { w: TILE, h: TILE }, { x: 12 * TILE, y: 6 * TILE }), comps: [{ type: Inventory.type }] }
const den: CreatureSpawner = { id: 'den', name: 'Den', monsterId: 'wolf', at: { x: 10 * TILE, y: 10 * TILE }, disposition: 'hostile', spawnWhen: 'flag', spawnFlag: 'never_set', resetWhen: 'never' } as never
const meadow = maps.create('Meadow', { tile: { w: TILE, h: TILE }, layers: [{ ...withChildren(field, [...field.layers, crate, sign]), spawners: [den] } as MapLayerData] })
const world = worlds.create('Vale').id
const MEADOW = (await addMap(world, meadow.id))!
const hero = saveSheet({ id: null, title: 'Mira', fields: [], values: {} }).id
saves.create(world, 'Run', false)
factions.save({ id: 'guild', name: 'Guild', power: 40 }, world)
factions.save({ id: 'drifters', name: 'Drifters' }, world)
const CRATE = placedKey({ map: MEADOW, id: crate.id })
const SIGN = placedKey({ map: MEADOW, id: sign.id })
const shown: { event: string; payload: Record<string, unknown> }[] = []

const now = () => saves.currentOrNull(world)!
const asBoard = (b: Graph, more: object = {}) =>
  ({ edges: b.edges, nodes: b.nodes.map((n) => ({ ...n, title: n.id, data: n.params })), id: 'b', title: 'Trap', worldId: world, boardKind: 'logic', trigger: {}, ...more }) as unknown as Story
const run = (b: Graph, more: object = {}) => runLogicBoardLive({ worldId: world, boardId: 'b', board: asBoard(b), triggererId: hero, ...more })
const reached = () => probed.map((p) => p.node)
const alive = () => GameEntity.fromRecord(getSheet(hero).game!, gameCatalog())
const health = () => Math.round(alive().comp(Body)!.get())
const issuesOf = (res: { issues: { message: string }[] }) => res.issues.map((i) => i.message)

/** A board that does one thing to whoever set it off, then probes one of its outputs. */
const one = (kind: string, params: Record<string, unknown> = {}, { target = 'triggerer', probe = '' } = {}) =>
  board({ root: ['logic_root'], act: [kind, params], then: ['test_probe'] }, [
    'root.exec>act.exec',
    ...(target ? ([`root.${target}>act.target`] as const) : []),
    'act.next>then.exec',
    ...(probe ? ([`act.${probe}>then.value`] as const) : [])
  ])
const standing = () => Object.keys(now().stand[MEADOW] ?? {})

beforeEach(() => {
  probed.length = 0
  shown.length = 0
  setPlaySink((event, payload) => shown.push({ event, payload: payload as never }))
  setGame(hero, defaultCharacterGameRecord('Mira'))
  saves.write({
    ...now(),
    party: [hero],
    battle: null,
    flags: {},
    thingFlags: {},
    spawnerStates: {},
    records: { ...now().records, spawners: {} },
    stand: { [MEADOW]: { [hero]: { layer: field.id, at: { x: 3 * TILE, y: 5 * TILE } } } }
  })
  for (const listed of storyboards.list(world)) storyboards.remove(world, listed.id)
})
after(() => fs.rmSync(home, { recursive: true, force: true }))

test('Deal Damage and Heal change the target and give out what really moved', async () => {
  const full = health()
  assert.deepEqual(issuesOf(await run(one('logic_deal_damage', { 'inline:amount': 3 }, { probe: 'dealt' }))), [])
  assert.equal(health(), full - 3)
  assert.equal(probed[0].value, 3)
  await run(one('logic_heal', { 'inline:amount': 50 }, { probe: 'healed' }))
  assert.equal(health(), full)
  assert.equal(probed[1].value, 3, 'only what was missing')
  await run(one('logic_deal_damage', { 'inline:amount': 1, 'inline:times': 3 }, { probe: 'dealt' }))
  assert.equal(probed[2].value, 3)
})

test('damage reaches things placed on a map, and nothing is dealt to what has no health', async () => {
  await run(one('logic_deal_damage', { 'inline:amount': 4 }, { target: 'source', probe: 'dealt' }), { sourceId: CRATE })
  assert.equal(probed[0].value, 4)
  const res = await run(one('logic_deal_damage', { 'inline:amount': 4 }, { target: 'source', probe: 'dealt' }), { sourceId: SIGN })
  assert.equal(probed[1].value, 0)
  assert.ok(res.appliedLog.some((l) => /cannot take damage/.test(l)), res.appliedLog.join('\n'))
})

test('with nothing wired to Target, every action says so and the board goes on', async () => {
  for (const kind of ['logic_deal_damage', 'logic_heal', 'logic_modify_buff', 'logic_modify_inventory', 'logic_roll_loot', 'logic_start_combat']) {
    probed.length = 0
    assert.match(issuesOf(await run(one(kind, {}, { target: '' }))).join(), /requires a wired Target/, kind)
    assert.deepEqual(reached(), ['then'], kind)
  }
})

test('Modify Buff puts on stacks for some rounds, and takes them off', async () => {
  const chill = () => alive().comp(Buffs)?.held.find((b) => b.id === 'chilled')
  assert.deepEqual(issuesOf(await run(one('logic_modify_buff', { 'inline:buff': 'chilled', 'inline:stacks': 2, 'inline:rounds': 4 }))), [])
  assert.equal(chill()?.stacks, 2)
  assert.equal(chill()?.remaining, 24)
  await run(one('logic_modify_buff', { 'inline:buff': 'chilled', 'inline:stacks': 1, 'inline:rounds': 0 }))
  assert.equal(chill()?.stacks, 3)
  assert.equal(chill()?.remaining, 60, 'no rounds: as long as the buff says')
  await run(one('logic_modify_buff', { 'inline:buff': 'chilled', 'inline:action': 'remove' }))
  assert.equal(chill(), undefined)
})

test('Give or Take Item and Roll Loot Table reach the target’s bag', async () => {
  const bag = () => alive().comp(Inventory)!
  const gold = bag().gold
  const pouches = () => bag().items.reduce((n, item) => n + (item.params.id === 'coin_pouch' ? item.count : 0), 0)
  assert.deepEqual(issuesOf(await run(one('logic_modify_inventory', { 'inline:item': 'coin_pouch', 'inline:count': 5, 'inline:gold': 10 }))), [])
  assert.equal(pouches(), 5)
  assert.equal(bag().gold, gold + 10)
  await run(one('logic_modify_inventory', { 'inline:item': 'coin_pouch', 'inline:count': 2, 'inline:action': 'take' }))
  assert.equal(pouches(), 3)
  assert.deepEqual(issuesOf(await run(one('logic_roll_loot', { 'inline:table': 'purse' }))), [])
  assert.equal(pouches(), 5)
  assert.equal(bag().gold, gold + 17)
})

test('Pay takes the whole price or nothing at all', async () => {
  const bag = () => alive().comp(Inventory)!
  await run(one('logic_modify_inventory', { 'inline:item': 'coin_pouch', 'inline:count': 3, 'inline:gold': 20 }))
  const gold = bag().gold
  const pouches = bag().countOf('coin_pouch')
  const pay = async (price: Record<string, unknown>, more: object = {}) => {
    probed.length = 0
    const b = board({ root: ['logic_root'], pay: ['logic_pay', price], yes: ['test_probe'], no: ['test_probe'] }, ['root.exec>pay.exec', 'root.triggerer>pay.target', 'pay.paid>yes.exec', 'pay.short>no.exec'])
    const res = await run(b, more)
    return { went: reached().join(), issues: issuesOf(res), log: res.appliedLog.join('\n') }
  }
  const short = await pay({ 'inline:gold': 5, 'inline:item': 'coin_pouch', 'inline:count': pouches + 1 })
  assert.deepEqual([short.went, short.issues], ['no', []])
  assert.match(short.log, /does not have .*Coin Pouch/)
  assert.deepEqual([bag().gold, bag().countOf('coin_pouch')], [gold, pouches], 'the gold stays when the Item is short')
  assert.equal((await pay({ 'inline:gold': gold + 1 })).went, 'no')
  assert.deepEqual(await pay({ 'inline:gold': 5, 'inline:item': 'coin_pouch', 'inline:count': 2 }).then((r) => [r.went, r.issues]), ['yes', []])
  assert.deepEqual([bag().gold, bag().countOf('coin_pouch')], [gold - 5, pouches - 2])
  assert.equal((await pay({})).went, 'yes', 'no price is free')
  const bagless = await pay({ 'inline:gold': 1 }, { triggererId: CRATE })
  assert.equal(bagless.went, 'no')
  assert.match(bagless.issues.join(), /no inventory/)
})

test('Spawn Entities puts them on the map and hands on who they are', async () => {
  const b = board(
    { root: ['logic_root'], act: ['logic_spawn_entity', { 'inline:creature': 'wolf', 'inline:count': 3 }], each: ['logic_for_each_entity'], hit: ['logic_deal_damage', { 'inline:amount': 5 }], then: ['test_probe'] },
    ['root.exec>act.exec', 'act.next>each.exec', 'act.spawned>each.list', 'each.loop>hit.exec', 'each.item>hit.target', 'hit.next>then.exec', 'hit.dealt>then.value']
  )
  assert.deepEqual(issuesOf(await run(b)), [])
  assert.deepEqual(probed.map((p) => p.value), [5, 5, 5], 'each one spawned is really hurt')
  const wolves = standing().filter((id) => id !== hero)
  assert.equal(wolves.length, 3)
  assert.equal(new Set(wolves.map((id) => JSON.stringify(now().stand[MEADOW][id].at))).size, 3, 'none on top of another')
  assert.match(issuesOf(await run(one('logic_spawn_entity', { 'inline:creature': 'gryphon' }, { target: '' }))).join(), /no creature "gryphon"/)
  assert.equal(standing().length, 4)
})

test('an action does it to everyone in a Group wired to its Target, and to nobody in an empty one', async () => {
  const pack = (kind: string, params: Record<string, unknown>, out?: string) =>
    board(
      { root: ['logic_root'], act: ['logic_spawn_entity', { 'inline:creature': 'wolf', 'inline:count': 3 }], all: [kind, params], then: ['test_probe'] },
      ['root.exec>act.exec', 'act.next>all.exec', 'act.spawned>all.target', 'all.next>then.exec', ...(out ? [`all.${out}>then.value` as const] : [])]
    )
  assert.deepEqual(issuesOf(await run(pack('logic_deal_damage', { 'inline:amount': 5 }, 'dealt'))), [])
  assert.deepEqual(probed.map((p) => p.value), [15], 'Dealt is all of them together, and Then runs once')
  for (const [kind, params] of [
    ['logic_heal', { 'inline:amount': 5 }],
    ['logic_modify_buff', { 'inline:buff': 'chilled' }],
    ['logic_move_entity', { 'inline:map': MEADOW, 'inline:position': [4, 4] }],
    ['piece:action.kill', {}]
  ] as const) assert.deepEqual(issuesOf(await run(pack(kind, params))), [], kind)
  const killed = (await run(pack('piece:action.kill', {}))).appliedLog.filter((line) => /kill|dies|dead|falls|slain/i.test(line))
  assert.equal(killed.length, 3, `each of them: ${killed.join('\n')}`)

  const bag = () => alive().comp(Inventory)!
  const party = (kind: string, params: Record<string, unknown>) =>
    board({ root: ['logic_root'], who: ['logic_get_party'], all: [kind, params], then: ['test_probe'] }, ['root.exec>all.exec', 'who.entities>all.target', 'all.next>then.exec'])
  const [gold, pouches] = [bag().gold, bag().countOf('coin_pouch')]
  assert.deepEqual(issuesOf(await run(party('logic_modify_inventory', { 'inline:item': 'coin_pouch', 'inline:count': 2, 'inline:gold': 7 }))), [])
  assert.deepEqual([bag().gold, bag().countOf('coin_pouch')], [gold + 7, pouches + 2])

  probed.length = 0
  saves.write({ ...now(), party: [] })
  const before = health()
  const empty = await run(party('logic_deal_damage', { 'inline:amount': 5 }))
  assert.deepEqual(issuesOf(empty), [], 'an empty Group is no mistake')
  assert.equal(health(), before)
  assert.equal(probed.length, 1, 'and the board goes on')
})

test('Rolls: a Group rolls one for each target unless told to share, for wired dice, dice in a game piece and loot', async () => {
  const PACK = 8
  /** What the board said of each raider, once with a roll each and once with one for all. */
  const rolled = async (kind: string, params: Record<string, unknown>, amounts: RegExp, dice = '') => {
    const said = async (how: object) => {
      const b = board(
        { root: ['logic_root'], act: ['logic_spawn_entity', { 'inline:creature': 'raider', 'inline:count': PACK }], roll: ['logic_dice', { value: dice || '1d6' }], all: [kind, { ...params, ...how }], then: ['test_probe'] },
        ['root.exec>act.exec', 'act.next>all.exec', 'act.spawned>all.target', 'all.next>then.exec', ...(dice ? ['roll.value>all.amount' as const] : [])]
      )
      const res = await run(b)
      assert.deepEqual(issuesOf(res), [], kind)
      const found = res.appliedLog.flatMap((line) => line.match(amounts)?.slice(1) ?? [])
      assert.equal(found.length, PACK, `${kind}: ${res.appliedLog.join('\n')}`)
      return new Set(found).size
    }
    assert.ok((await said({})) > 1, `${kind}: each their own`)
    assert.equal(await said({ 'inline:rolls': 'same' }), 1, `${kind}: the same for all`)
  }
  await rolled('logic_deal_damage', {}, /^Dealt (\d+)/, '1d10')
  await rolled('piece:action.modifyStat', { 'inline:stat': 'str', 'inline:amount': '1d1000' }, /str changed from 10 to (\d+)/)
  await rolled('logic_roll_loot', { 'inline:table': 'hoard' }, /received (\d+) gold/)
})

test('Start Combat brings the creature in and the fight is still on once the board is through', async () => {
  assert.deepEqual(issuesOf(await run(one('logic_start_combat', { 'inline:creature': 'wolf' }))), [])
  assert.ok(now().battle)
  assert.equal(standing().length, 2)
  assert.match(issuesOf(await run(one('logic_start_combat', { 'inline:creature': 'wolf' }))).join(), /fight|combat|battle/i)
  assert.equal(standing().length, 2, 'a refused fight brings nobody in')
})

test('what a spell sets off is not written over by the characters it held', () => {
  const hurt = health() - 4
  runEffects({ defs: [{ type: 'action.damage', amount: '4' }, { type: 'world.startCombat', creature: 'wolf' }], target: { sheet: hero }, user: { sheet: hero }, world, actorSheet: hero })
  assert.ok(now().battle)
  assert.equal(health(), hurt)
})

test('Control Spawner spawns, turns off and refuses a spawner that is not there', async () => {
  const control = (action: string, spawner = `${MEADOW}:den`) => run(one('logic_control_spawner', { 'inline:spawnerId': spawner, 'inline:action': action }, { target: '' }))
  assert.deepEqual(issuesOf(await control('disable', 'den')), [], 'an id alone is looked for on the main map')
  assert.equal(now().spawnerStates?.[MEADOW]?.den?.disabled, true)
  assert.deepEqual(issuesOf(await control('enable')), [])
  assert.equal(now().spawnerStates?.[MEADOW]?.den?.disabled, false)
  assert.match(issuesOf(await control('trigger', 'lair')).join(), /no spawner "lair"/)
})

test('Faction Shift changes power and stance, posts its notice, and owns up when a faction has no Power', async () => {
  const shift = (faction: string, more: object = {}) => run(one('logic_faction_shift', { 'inline:faction': faction, 'inline:powerDelta': 5, ...more }, { target: '' }))
  assert.deepEqual(issuesOf(await shift('guild', { 'inline:stance': 'hostile', 'inline:notice': 'The gates are shut.' })), [])
  const guild = factions.find('guild', world, 'play')!
  assert.equal(guild.power, 45)
  assert.equal(guild.defaultStance, 'hostile')
  assert.equal(worlds.board(world).at(-1)?.message, 'The gates are shut.')
  assert.match(issuesOf(await shift('drifters')).join(), /no Power/)
  assert.match(issuesOf(await shift('nobody')).join(), /no faction "nobody"/)
})

test('Advance Clock moves the clock by minutes and buffs run down', async () => {
  await run(one('logic_modify_buff', { 'inline:buff': 'chilled', 'inline:rounds': 5 }))
  const before = now().clock.time
  assert.deepEqual(issuesOf(await run(one('logic_advance_clock', { 'inline:minutes': 30 }, { target: '' }))), [])
  assert.equal(now().clock.time - before, 30 * 60)
  assert.equal(alive().comp(Buffs)?.held.length, 0)
})

test('Log Almanac, Toggle Map Layer, Play Effect and Invoke Storyboard refuse what is not there', async () => {
  const plain = (kind: string, params: object) => run(one(kind, params as never, { target: '' }))
  const layer = (id: string) => plain('logic_toggle_map_layer', { 'inline:layerId': id, 'inline:visible': 0 })
  assert.match(issuesOf(await layer('secret_door')).join(), /no layer "secret_door"/)
  assert.deepEqual(issuesOf(await layer(`${MEADOW}:${field.id}`)), [])
  assert.equal(now().mapLayers?.[MEADOW]?.[field.id]?.visible, false)
  assert.match(issuesOf(await plain('logic_play_vfx', {})).join(), /no effect is picked/)
  assert.match(issuesOf(await run(board({ root: ['logic_root'], act: ['logic_invoke_storyboard', { 'inline:storyboard': 'gone' }] }, ['root.exec>act.exec']))).join(), /no Storyboard "gone"/)
  assert.deepEqual(shown, [])
  const book = almanacs.list().find((a) => a.id === now().almanacId || a.worldId === world)
  const wrote = await plain('logic_log_almanac', { 'inline:text': 'It rained.' })
  if (book) assert.ok(almanacs.get(book.id)?.entries.some((e) => e.summary === 'It rained.'))
  else assert.match(issuesOf(wrote).join(), /no Almanac/)
})

test('a flag can be a thing’s own, apart from the World’s', async () => {
  const flags = board(
    { root: ['logic_root'], set: ['logic_set_flag', { 'inline:key': 'open', 'inline:value': 'true' }], own: ['logic_get_flag', { 'inline:key': 'open' }], ours: ['logic_get_flag', { 'inline:key': 'open' }], yes: ['test_probe'], no: ['test_probe'] },
    ['root.exec>set.exec', 'root.source>set.of', 'set.next>own.exec', 'root.source>own.of', 'own.on>ours.exec', 'ours.on>yes.exec', 'ours.off>no.exec']
  )
  assert.deepEqual(issuesOf(await run(flags, { sourceId: CRATE })), [])
  assert.deepEqual(reached(), ['no'])
  assert.equal(now().thingFlags[effectTargetKey(thingRefOf(CRATE))!]?.open, true)
  assert.equal(now().flags.open, undefined)
})

/** A saved board that listens for `signal`. */
const listens = (id: string, signal: string, b: Graph) => storyboards.save(world, asBoard(b, { id, title: id, trigger: { signals: [signal] } }))
const emits = (signal: string, payload = '') => ['logic_emit_signal', { 'inline:signal': signal, 'inline:payload': payload }] as const

test('Emit Signal runs what listens before the board goes on, with who and what it was', async () => {
  listens('alarm', 'lever', board({ root: ['logic_root'], set: ['logic_set_flag', { 'inline:key': 'heard' }] }, ['root.exec>set.exec', 'root.payload>set.value']))
  const pull = board(
    { root: ['logic_root'], act: emits('lever', 'red'), got: ['logic_get_flag', { 'inline:key': 'heard' }], yes: ['test_probe'], no: ['test_probe'] },
    ['root.exec>act.exec', 'act.next>got.exec', 'got.on>yes.exec', 'got.off>no.exec']
  )
  assert.deepEqual(issuesOf(await run(pull)), [])
  assert.equal(now().flags.heard, 'red')
  assert.deepEqual(reached(), ['yes'])
})

test('boards that set each other off by signal stop', async () => {
  const answer = (signal: string) => board({ root: ['logic_root'], seen: ['test_probe'], act: emits(signal) }, ['root.exec>seen.exec', 'seen.next>act.exec'])
  listens('ping', 'ping', answer('pong'))
  listens('pong', 'pong', answer('ping'))
  await run(board({ root: ['logic_root'], act: emits('ping') }, ['root.exec>act.exec']))
  assert.equal(probed.length, 2)
})

test('a Storyboard that listens is run by the engine and shown to Play', async () => {
  storyboards.save(world, { id: 'tale', title: 'Tale', worldId: world, boardKind: 'storyboard', trigger: { signals: ['horn'] }, nodes: [{ id: 'n', kind: 'set_var', title: 'Note it', position: { x: 0, y: 0 }, data: {} }], edges: [] })
  await run(board({ root: ['logic_root'], act: emits('horn') }, ['root.exec>act.exec']))
  const told = shown.find((s) => s.event === 'play.storyboard')
  assert.equal(told?.payload.storyboardId, 'tale')
  assert.ok(told?.payload.run)
})

test('a rest set off by a board is a real one', async () => {
  await run(one('logic_deal_damage', { 'inline:amount': 3 }))
  const [hurt, before] = [health(), now().clock.time]
  assert.deepEqual(issuesOf(await run(board({ root: ['logic_root'], nap: [pieceNodeId('world.longRest'), { 'inline:safe': true }] }, ['root.exec>nap.exec', 'root.triggerer>nap.target']))), [])
  assert.ok(now().clock.time > before, 'time went by')
  assert.ok(health() > hurt, 'and they feel better')
})
