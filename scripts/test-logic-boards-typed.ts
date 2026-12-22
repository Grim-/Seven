import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import './support/viteGlob'

// Loaded after the glob hook (Logic Board nodes and ports load their folders). Game definitions
// bring their Logic Board ports (Item, Damage Type, Creature…), as in the app.
const { parseLogicRecipe } = await import('../src/shared/graphTypes/logicRecipeDsl')
const { nodeInputs, nodeOutputs, resolveWire, valuePart } = await import('../src/shared/graphTypes')
const { createMockLogicServices, evaluateLogicBoard } = await import('../src/shared/game/logicBoards/evaluate')
const { storyboardToLogicGraphDoc } = await import('../src/shared/game/logicBoards/graphDoc')
const { logicNodeRegistry } = await import('../src/shared/game/logicBoards/nodes')
await import('../src/shared/game/defs')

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

    // Verify all ports exist on source & target node specs and NO two nodes overlap in layout
    const doc = storyboardToLogicGraphDoc(board)
    for (const e of doc.edges) {
      const fn = doc.nodes.find((x) => x.id === e.fromNodeId)
      const tn = doc.nodes.find((x) => x.id === e.toNodeId)
      const fsSpec = fn ? logicNodeRegistry.get(fn.kind) : undefined
      const tsSpec = tn ? logicNodeRegistry.get(tn.kind) : undefined
      assert.ok(fsSpec && tsSpec, `${file} edge ${e.id} references missing node spec`)
      const outs = nodeOutputs(fsSpec, fn!.params).map((p) => p.id)
      const ins = nodeInputs(tsSpec, tn!.params).map((p) => p.id)
      assert.ok(outs.includes(e.fromPort), `${file} bad fromPort "${e.fromNodeId}.${e.fromPort}" (valid: ${outs.join(', ')})`)
      assert.ok(ins.includes(e.toPort ?? ''), `${file} bad toPort "${e.toNodeId}.${e.toPort}" (valid: ${ins.join(', ')})`)
    }
    for (let i = 0; i < board.nodes.length; i++) {
      for (let j = i + 1; j < board.nodes.length; j++) {
        const a = board.nodes[i]
        const b = board.nodes[j]
        const overlapX = Math.abs(a.x - b.x) < 400
        const overlapY = Math.abs(a.y - b.y) < 240
        assert.ok(
          !(overlapX && overlapY),
          `${file} has overlapping nodes "${a.id}" (${a.x},${a.y}) and "${b.id}" (${b.x},${b.y})`
        )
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
  assert.ok(mock.log.some((l) => l.includes('weather="snow"') && l.includes('world:w_north:frost_pass')))
  assert.ok(mock.log.some((l) => l.includes('Ran Map Graph') && l.includes('world:w_north:frost_pass') && l.includes('weather=snow')))
})

test('Cold Front map mutation freezes an existing temperate map to snow/ice without changing its coastline', async () => {
  const { evaluateGraph, MAP_GRAPH_KIND, parseMapRecipeDsl, seedNumber } = await import('../src/shared/graphTypes')
  const { mapNodeRegistry } = await import('../src/shared/extensions/mapGen/nodes')
  const { mapGraphResult } = await import('../src/shared/mapGen/nodes/result')
  const { setMapGenHost } = await import('../src/shared/mapGen/host')
  const { mapGenMaterialRegistry } = await import('../src/shared/extensions/mapGen/materials')
  const { pathToFileURL } = await import('node:url')
  const MAT_DIR = path.resolve(process.cwd(), 'src/shared/mapGen/materials')
  for (const f of fs.readdirSync(MAT_DIR)) {
    if (f.endsWith('.ts')) await import(pathToFileURL(path.join(MAT_DIR, f)).href)
  }
  await import('../src/shared/mapGen/biomes/temperate')
  await import('../src/shared/mapGen/biomes/tundra')
  const NODE_DIR = path.resolve(process.cwd(), 'src/shared/mapGen/nodes/defs')
  for (const f of fs.readdirSync(NODE_DIR)) {
    if (f.endsWith('.ts')) await import(pathToFileURL(path.join(NODE_DIR, f)).href)
  }

  const MAP_RECIPE_DIR = path.resolve(process.cwd(), 'src/shared/mapGen/recipes')
  const baseParsed = parseMapRecipeDsl(
    fs.readFileSync(path.join(MAP_RECIPE_DIR, 'overworld-stamped.maprecipe'), 'utf8'),
    mapNodeRegistry
  )
  const coldParsed = parseMapRecipeDsl(
    fs.readFileSync(path.join(MAP_RECIPE_DIR, 'mutate-cold-front.maprecipe'), 'utf8'),
    mapNodeRegistry
  )
  assert.equal(baseParsed.errors.length, 0, `base recipe errors: ${JSON.stringify(baseParsed.errors)}`)
  assert.equal(coldParsed.errors.length, 0, `cold recipe errors: ${JSON.stringify(coldParsed.errors)}`)
  assert.ok(baseParsed.recipe && coldParsed.recipe)

  const baseGraph = { ...baseParsed.recipe.graph, width: 32, height: 32, seed: 'test-island-1' }
  const beforeRun = await evaluateGraph(baseGraph, mapNodeRegistry, MAP_GRAPH_KIND, {
    width: 32,
    height: 32,
    seed: seedNumber('test-island-1')
  })
  const beforeOut = mapGraphResult(baseGraph, beforeRun)
  assert.ok(beforeOut, 'base island should produce a map')

  setMapGenHost({
    version: () => 1,
    findMap: async () => ({
      key: 'world:w_test:m1',
      data: {
        id: 'm1',
        name: 'Test Island',
        size: { w: 32 * 32, h: 32 * 32 },
        tile: { w: 32, h: 32 },
        layers: [],
        tilesets: [],
        generator: baseGraph
      } as never
    })
  })

  const { writeMapRef } = await import('../src/shared/mapGen/mapRef')
  const boundColdGraph = {
    ...coldParsed.recipe.graph,
    width: 32,
    height: 32,
    nodes: coldParsed.recipe.graph.nodes.map((n) =>
      n.kind === 'get_map' ? { ...n, params: { ...n.params, map: writeMapRef({ kind: 'world', world: 'w_test', map: 'm1' }) } } : n
    )
  }
  const afterRun = await evaluateGraph(boundColdGraph, mapNodeRegistry, MAP_GRAPH_KIND, {
    width: 32,
    height: 32,
    seed: seedNumber('cold-front')
  })
  const afterOut = mapGraphResult(boundColdGraph, afterRun)
  assert.ok(afterOut, 'cold front mutation should produce a map')

  // Exact same coastline / land shape
  assert.deepEqual(Array.from(afterOut.map.channels.land ?? []), Array.from(beforeOut.map.channels.land ?? []))

  // Tiles actually changed to snow / ice
  const snowCode = mapGenMaterialRegistry.get('snow')?.code
  const iceCode = mapGenMaterialRegistry.get('ice')?.code
  assert.ok(snowCode !== undefined && iceCode !== undefined)
  const snowCount = Array.from(afterOut.map.tiles).filter((c) => c === snowCode).length
  const iceCount = Array.from(afterOut.map.tiles).filter((c) => c === iceCode).length
  assert.ok(snowCount > 0, `Expected snow tiles after Cold Front, got ${snowCount}`)
  assert.ok(iceCount > 0, `Expected ice tiles after Cold Front, got ${iceCount}`)
})

test('FillMapNode aborts instead of wiping to a solid tile when wired Map input fails', async () => {
  const { evaluateGraph, MAP_GRAPH_KIND, parseMapRecipeDsl, seedNumber } = await import('../src/shared/graphTypes')
  const { mapNodeRegistry } = await import('../src/shared/extensions/mapGen/nodes')
  const { mapGraphResult } = await import('../src/shared/mapGen/nodes/result')

  const MAP_RECIPE_DIR = path.resolve(process.cwd(), 'src/shared/mapGen/recipes')
  const coldParsed = parseMapRecipeDsl(
    fs.readFileSync(path.join(MAP_RECIPE_DIR, 'mutate-cold-front.maprecipe'), 'utf8'),
    mapNodeRegistry
  )
  assert.ok(coldParsed.recipe)

  // Leave n_map at "@active" (unbound, as in standalone editor preview)
  const run = await evaluateGraph(coldParsed.recipe.graph, mapNodeRegistry, MAP_GRAPH_KIND, {
    width: 16,
    height: 16,
    seed: seedNumber('cold-front')
  })
  const out = mapGraphResult(coldParsed.recipe.graph, run)
  assert.equal(out, null, 'Unbound @active must NOT produce a solid-color blank map')
  const freezeIssues = run.nodes.get('n_snow')?.issues ?? []
  assert.ok(freezeIssues.length > 0, 'FillMapNode should report why it aborted')
})

test('GetMapNode reads painted (non-generator) maps from tile layers so Cold Front preserves their shape', async () => {
  const { evaluateGraph, MAP_GRAPH_KIND, parseMapRecipeDsl, seedNumber } = await import('../src/shared/graphTypes')
  const { mapNodeRegistry } = await import('../src/shared/extensions/mapGen/nodes')
  const { mapGraphResult } = await import('../src/shared/mapGen/nodes/result')
  const { setMapGenHost } = await import('../src/shared/mapGen/host')
  const { mapGenMaterialRegistry } = await import('../src/shared/extensions/mapGen/materials')
  const { writeMapRef } = await import('../src/shared/mapGen/mapRef')

  const MAP_RECIPE_DIR = path.resolve(process.cwd(), 'src/shared/mapGen/recipes')
  const coldParsed = parseMapRecipeDsl(
    fs.readFileSync(path.join(MAP_RECIPE_DIR, 'mutate-cold-front.maprecipe'), 'utf8'),
    mapNodeRegistry
  )
  assert.ok(coldParsed.recipe)

  // 8x8 painted map: inner 4x4 is walkable land (gid=1, col=0), outer ring is water (gid=0)
  const tiles = new Array(64).fill(0)
  for (let y = 2; y < 6; y++) for (let x = 2; x < 6; x++) tiles[y * 8 + x] = 1
  setMapGenHost({
    version: () => 2,
    findMap: async () => ({
      key: 'world:w_painted:m_painted',
      data: {
        id: 'm_painted',
        name: 'Painted Island',
        size: { w: 8 * 32, h: 8 * 32 },
        tile: { w: 32, h: 32 },
        layers: [{ id: 'g1', kind: 'tiles', name: 'Ground', columns: 8, rows: 8, tiles, visible: true, opacity: 1 }],
        tilesets: []
      } as never
    })
  })

  const bound = {
    ...coldParsed.recipe.graph,
    width: 8,
    height: 8,
    nodes: coldParsed.recipe.graph.nodes.map((n) =>
      n.kind === 'get_map'
        ? { ...n, params: { ...n.params, map: writeMapRef({ kind: 'world', world: 'w_painted', map: 'm_painted' }) } }
        : n
    )
  }
  const run = await evaluateGraph(bound, mapNodeRegistry, MAP_GRAPH_KIND, {
    width: 8,
    height: 8,
    seed: seedNumber('cold-front')
  })
  const out = mapGraphResult(bound, run)
  assert.ok(out, 'Painted map should be mutated in place')
  const snowCode = mapGenMaterialRegistry.get('snow')?.code
  assert.ok(snowCode !== undefined)
  assert.equal(out.map.tiles[3 * 8 + 3], snowCode, 'Inner land cell should freeze to snow')
  assert.equal(out.map.channels.land?.[0], 0, 'Outer water cell must stay non-land')
  assert.equal(out.map.channels.land?.[3 * 8 + 3], 1, 'Inner land cell must stay land')
})

test('every built-in .logicrecipe uses only real registered VFX prefabs, weather IDs, and mood presets', async () => {
  const { BUILTIN_WEATHER_DEFS } = await import('../src/shared/game/weather')
  const { ZONE_MOOD_PRESETS } = await import('../src/shared/game/components/zone/ZoneAtmosphere')
  const VFX_DIR = path.resolve(process.cwd(), 'src/shared/vfx/recipes/builtin')
  const realVfxIds = new Set<string>()
  for (const f of fs.readdirSync(VFX_DIR)) {
    if (!f.endsWith('.vfxrecipe')) continue
    const m = fs.readFileSync(path.join(VFX_DIR, f), 'utf8').match(/^id\s*=\s*(\S+)/m)
    if (m) realVfxIds.add(m[1])
  }
  const realWeathers = new Set(BUILTIN_WEATHER_DEFS.map((w) => w.id))
  const realMoods = new Set<string>(ZONE_MOOD_PRESETS)

  for (const f of fs.readdirSync(LOGIC_DIR)) {
    if (!f.endsWith('.logicrecipe')) continue
    const raw = fs.readFileSync(path.join(LOGIC_DIR, f), 'utf8')
    const parsed = parseLogicRecipe(raw, f)
    assert.ok(parsed.recipe, `Failed to parse ${f}`)
    for (const node of parsed.recipe.board.nodes) {
      const data = (node.data ?? {}) as Record<string, unknown>
      const prefab = typeof data['inline:prefab'] === 'string' ? data['inline:prefab'].trim() : ''
      const vfx = typeof data['inline:vfx'] === 'string' ? data['inline:vfx'].trim() : ''
      if (prefab) assert.ok(realVfxIds.has(prefab), `${f}: unknown VFX prefab "${prefab}" on node "${node.id}"`)
      if (vfx) assert.ok(realVfxIds.has(vfx), `${f}: unknown VFX effect "${vfx}" on node "${node.id}"`)
      if (String(node.kind) === 'logic_weather_ref' && typeof data['inline:value'] === 'string' && data['inline:value'].trim()) {
        assert.ok(realWeathers.has(data['inline:value'].trim()), `${f}: unknown weather "${data['inline:value']}"`)
      }
      if (typeof data['inline:mood'] === 'string' && data['inline:mood'].trim()) {
        assert.ok(realMoods.has(data['inline:mood'].trim()), `${f}: unknown mood "${data['inline:mood']}"`)
      }
    }
  }
})

test('Cold Front on Enclosed Central Island preserves sea_water, freezes ground to snow and rivers/shallows to ice (never 1 solid tile)', async () => {
  const { evaluateGraph, MAP_GRAPH_KIND, parseMapRecipeDsl, seedNumber } = await import('../src/shared/graphTypes')
  const { mapNodeRegistry } = await import('../src/shared/extensions/mapGen/nodes')
  const { mapGraphResult } = await import('../src/shared/mapGen/nodes/result')
  const { setMapGenHost } = await import('../src/shared/mapGen/host')
  const { mapGenMaterialRegistry } = await import('../src/shared/extensions/mapGen/materials')
  const { writeMapRef } = await import('../src/shared/mapGen/mapRef')

  const MAP_RECIPE_DIR = path.resolve(process.cwd(), 'src/shared/mapGen/recipes')
  const encParsed = parseMapRecipeDsl(
    fs.readFileSync(path.join(MAP_RECIPE_DIR, 'overworld-enclosed.maprecipe'), 'utf8'),
    mapNodeRegistry
  )
  const coldParsed = parseMapRecipeDsl(
    fs.readFileSync(path.join(MAP_RECIPE_DIR, 'mutate-cold-front.maprecipe'), 'utf8'),
    mapNodeRegistry
  )
  const thawParsed = parseMapRecipeDsl(
    fs.readFileSync(path.join(MAP_RECIPE_DIR, 'mutate-thaw-spring.maprecipe'), 'utf8'),
    mapNodeRegistry
  )
  assert.ok(encParsed.recipe && coldParsed.recipe && thawParsed.recipe)

  const baseGraph = { ...encParsed.recipe.graph, width: 48, height: 48, seed: 'enclosed-7' }
  setMapGenHost({
    version: () => 3,
    findMap: async () => ({
      key: 'world:w_enc:m_enc',
      data: {
        id: 'm_enc',
        name: 'Enclosed Island',
        size: { w: 48 * 32, h: 48 * 32 },
        tile: { w: 32, h: 32 },
        layers: [],
        tilesets: [],
        generator: baseGraph
      } as never
    })
  })

  const boundCold = {
    ...coldParsed.recipe.graph,
    width: 48,
    height: 48,
    nodes: coldParsed.recipe.graph.nodes.map((n) =>
      n.kind === 'get_map'
        ? { ...n, params: { ...n.params, map: writeMapRef({ kind: 'world', world: 'w_enc', map: 'm_enc' }) } }
        : n
    )
  }
  const coldRun = await evaluateGraph(boundCold, mapNodeRegistry, MAP_GRAPH_KIND, {
    width: 48,
    height: 48,
    seed: seedNumber('cold-front')
  })
  const coldOut = mapGraphResult(boundCold, coldRun)
  assert.ok(coldOut, 'Cold Front must output a map')

  const uniqueCodes = new Set(Array.from(coldOut.map.tiles))
  assert.ok(uniqueCodes.size >= 3, `Expected at least 3 distinct tile codes (never 1 solid tile), got ${uniqueCodes.size}`)
  const seaCode = mapGenMaterialRegistry.get('sea_water')?.code
  const snowCode = mapGenMaterialRegistry.get('snow')?.code
  const iceCode = mapGenMaterialRegistry.get('ice')?.code
  assert.ok(seaCode !== undefined && snowCode !== undefined && iceCode !== undefined)
  assert.ok(Array.from(coldOut.map.tiles).filter((c) => c === seaCode).length > 0, 'Sea water must stay sea water')
  assert.ok(Array.from(coldOut.map.tiles).filter((c) => c === snowCode).length > 0, 'Walkable ground must turn to snow')
  assert.ok(Array.from(coldOut.map.tiles).filter((c) => c === iceCode).length > 0, 'Shallows/rivers must turn to ice')
})

test('set_atmosphere mutation preserves stackable VFX effects and effectsMode', async () => {
  const { cleanWorldMutation } = await import('../src/shared/game/mutations')
  const cleaned = cleanWorldMutation({
    kind: 'set_atmosphere',
    weather: 'snow',
    moodPreset: 'frost',
    moodStrength: 0.65,
    effects: [{ id: 'vfx:weather_snow', intensity: 1.2 }],
    effectsMode: 'merge'
  })
  assert.ok(cleaned && cleaned.kind === 'set_atmosphere')
  assert.equal(cleaned.effectsMode, 'merge')
  assert.equal(cleaned.effects?.length, 1)
  assert.equal(cleaned.effects?.[0].id, 'vfx:weather_snow')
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

test('typed port conversions and composite sub-port unfolding (Entity, Signal)', () => {
  assert.equal(resolveWire({ type: 'entity' }, { type: 'entityList' }).fit, 'converted')
  assert.equal(resolveWire({ type: 'string' }, { type: 'signal' }).fit, 'same')
  assert.equal(resolveWire({ type: 'item' }, { type: 'buff' }).fit, 'rejected')

  const hp = valuePart({ kind: 'entity', id: 'goblin', hp: 18 }, 'hp')
  assert.deepEqual(hp, { kind: 'number', type: 'float', lanes: [18] })
})

test('Deal Damage takes Amount and Damage Type directly; Set Flag takes a number or Bool wire', () => {
  const deal = logicNodeRegistry.get('logic_deal_damage')!
  const ins = Object.fromEntries(deal.inputs.map((p) => [p.id, p.type.type]))
  assert.equal(ins.amount, 'float')
  assert.equal(ins.type, 'damageType')
  assert.equal(ins.damage, undefined)
  for (const gone of ['logic_make_damage', 'logic_break_damage', 'logic_make_vec2']) assert.equal(logicNodeRegistry.has(gone), false, gone)
  assert.notEqual(resolveWire({ type: 'int' }, { type: 'float' }).fit, 'rejected')
  assert.notEqual(resolveWire({ type: 'float' }, { type: 'string' }).fit, 'rejected')
  assert.notEqual(resolveWire({ type: 'bool' }, { type: 'string' }).fit, 'rejected')
})
