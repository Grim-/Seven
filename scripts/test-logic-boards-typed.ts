import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { parseLogicRecipe } from '../src/shared/graphTypes/logicRecipeDsl'
import { resolveWire, valuePart } from '../src/shared/graphTypes'
import { createMockLogicServices, evaluateLogicBoard } from '../src/shared/game/logicBoards/evaluate'
import { storyboardToLogicGraphDoc } from '../src/shared/game/logicBoards/graphDoc'
import { logicNodeRegistry } from '../src/shared/game/logicBoards/nodes'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const LOGIC_DIR = path.resolve(HERE, '../src/shared/game/logicBoards/recipes/builtin')

test('every built-in .logicrecipe starts with permanent logic_root and uses registered typed Logic nodes', () => {
  const files = fs.readdirSync(LOGIC_DIR).filter((f) => f.endsWith('.logicrecipe')).sort()
  assert.ok(files.length >= 8, `Expected at least 8 rooted .logicrecipe files, found ${files.length}`)

  for (const file of files) {
    const raw = fs.readFileSync(path.join(LOGIC_DIR, file), 'utf8')
    const parsed = parseLogicRecipe(raw, file.replace(/\.logicrecipe$/i, ''))
    assert.equal(parsed.errors.length, 0, `${file} errors: ${JSON.stringify(parsed.errors)}`)
    assert.ok(parsed.recipe)
    const board = parsed.recipe.board
    assert.equal(board.nodes[0]?.kind, 'logic_root', `${file} must start with logic_root`)
    for (const node of board.nodes) {
      assert.ok(logicNodeRegistry.has(node.kind), `${file} uses unregistered logic node kind "${node.kind}"`)
    }
    if (file !== 'blank_logic.logicrecipe') {
      assert.ok(
        board.edges.some((e) => e.fromNodeId === board.nodes[0].id && e.fromPort === 'exec'),
        `${file} must wire logic_root.exec to an execution chain`
      )
      const connected = new Set<string>()
      for (const e of board.edges) {
        connected.add(e.fromNodeId)
        connected.add(e.toNodeId)
      }
      for (const node of board.nodes) {
        assert.ok(connected.has(node.id), `${file} has disconnected floating node "${node.id}"`)
      }
    }
  }
})

test('Reusable Spring Trap damages whoever/whatever triggered it (NPC), NOT hardcoded player', () => {
  const raw = fs.readFileSync(path.join(LOGIC_DIR, 'hazard_trap.logicrecipe'), 'utf8')
  const parsed = parseLogicRecipe(raw, 'trap')
  assert.ok(parsed.recipe)

  const mock = createMockLogicServices({ playerId: 'player_hero' })
  const doc = storyboardToLogicGraphDoc(parsed.recipe.board)
  const res = evaluateLogicBoard(doc, {
    worldId: 'w_darkwood',
    activeMapRef: 'world:w_darkwood:cellar',
    triggererId: 'goblin_raider_07',
    sourceId: 'trap_zone_1',
    position: [14, 9],
    seed: 42,
    services: mock.services
  })

  assert.equal(res.stoppedReason, 'completed')
  assert.equal(res.issues.length, 0, JSON.stringify(res.issues))
  assert.ok(mock.log.some((l) => l.includes('piercing damage to goblin_raider_07')), `Expected goblin damage, got: ${JSON.stringify(mock.log)}`)
  assert.ok(!mock.log.some((l) => l.includes('player_hero')), 'Trap must NEVER hit player_hero when goblin triggered it!')
  assert.ok(mock.log.some((l) => l.includes('world:w_darkwood:cellar') && l.includes('(14, 9)')))
})

test('Cold Front mutates Active Map weather to blizzard and runs Map Graph with biome + seed', () => {
  const raw = fs.readFileSync(path.join(LOGIC_DIR, 'cold_front_map_mutation.logicrecipe'), 'utf8')
  const parsed = parseLogicRecipe(raw, 'cold_front')
  assert.ok(parsed.recipe)

  const mock = createMockLogicServices()
  const doc = storyboardToLogicGraphDoc(parsed.recipe.board)
  const res = evaluateLogicBoard(doc, {
    worldId: 'w_north',
    activeMapRef: 'world:w_north:frost_pass',
    triggererId: 'player_hero',
    position: [4, 4],
    seed: 99,
    services: mock.services
  })

  assert.equal(res.stoppedReason, 'completed')
  assert.ok(mock.log.some((l) => l.includes('weather="blizzard"') && l.includes('world:w_north:frost_pass')))
  assert.ok(mock.log.some((l) => l.includes('Ran Map Graph') && l.includes('world:w_north:frost_pass') && l.includes('weather=blizzard')))
})

test('Random-Count Ambush Spawner rolls 2–5 creatures and For-Each buffs every spawned entity', () => {
  const raw = fs.readFileSync(path.join(LOGIC_DIR, 'random_encounter_spawner.logicrecipe'), 'utf8')
  const parsed = parseLogicRecipe(raw, 'random_spawner')
  assert.ok(parsed.recipe)

  const mock = createMockLogicServices()
  const doc = storyboardToLogicGraphDoc(parsed.recipe.board)
  const res = evaluateLogicBoard(doc, {
    worldId: 'w_north',
    activeMapRef: 'world:w_north:ambush_road',
    triggererId: 'player_hero',
    position: [20, 12],
    seed: 7,
    services: mock.services
  })

  assert.equal(res.stoppedReason, 'completed')
  const spawnLine = mock.log.find((l) => l.startsWith('Spawned '))
  assert.ok(spawnLine, 'Should spawn creatures')
  const count = Number(/^Spawned (\d+)x/.exec(spawnLine)?.[1] ?? 0)
  assert.ok(count >= 2 && count <= 5, `Expected 2..5 spawned, got ${count}`)
  const buffLines = mock.log.filter((l) => l.startsWith('apply buff '))
  assert.equal(buffLines.length, count, 'For Each should buff every spawned entity')
})

test('typed port conversions and composite sub-port unfolding (Damage, Entity, Signal)', () => {
  assert.equal(resolveWire({ type: 'entity' }, { type: 'entityList' }).fit, 'converted')
  assert.equal(resolveWire({ type: 'float' }, { type: 'damage' }).fit, 'converted')
  assert.equal(resolveWire({ type: 'string' }, { type: 'signal' }).fit, 'same')
  assert.equal(resolveWire({ type: 'item' }, { type: 'buff' }).fit, 'rejected')

  const dmgPart = valuePart({ kind: 'damage', amount: 18, damageType: 'fire' }, 'amount')
  assert.deepEqual(dmgPart, { kind: 'number', type: 'float', lanes: [18] })
  const dmgType = valuePart({ kind: 'damage', amount: 18, damageType: 'fire' }, 'type')
  assert.deepEqual(dmgType, { kind: 'ref', refType: 'damageType', id: 'fire' })
})
