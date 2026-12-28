/**
 * Verifies map recipe saving: saving a built-in or existing recipe as a new recipe vs. overwriting an existing saved
 * recipe in place (preserving id, updated name, description, tags, and graph changes without duplicating files).
 * Run: `npx tsx --tsconfig tsconfig.node.json --test scripts/test-map-recipe-save.ts`
 */
import './support/viteGlob'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, describe, it } from 'node:test'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-map-recipe-save-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

const { mapGraphStore } = await import('../src/engine/mapGraphs/store')
const { mapRecipeRegistry } = await import('../src/shared/mapGen')
const { COLLAPSED_KEY, EXPANDED_OUTPUTS_KEY, EXPOSED_PORTS_KEY, SETTINGS_OPEN_KEY, graphEvalKey } = await import('../src/shared/graphTypes')
const { completeMapLayer, mapSpaces, withNewSpace, withoutSpace } = await import('../src/shared/mapLayers/completeMap')
const { worlds } = await import('../src/engine/worlds/store')
const { maps } = await import('../src/engine/maps/store')
const { addWorldMap } = await import('../src/engine/worlds/worldMaps')
const { saves } = await import('../src/engine/worlds/saves')
const { ejectFromMapLayer } = await import('../src/engine/worlds/ejectFromLayer')
const { factions } = await import('../src/engine/factions/store')
await import('../src/engine/conversions/defs/factionRanks')
const { conversionById } = await import('../src/engine/conversions/registry')

after(() => fs.rmSync(home, { recursive: true, force: true }))

describe('Map recipe save & overwrite lifecycle', () => {
  it('saves as a new recipe, overwrites in place with updated metadata/nodes, and forks a separate new recipe cleanly', () => {
    const builtin = mapRecipeRegistry.list()[0]
    assert.ok(builtin, 'at least one built-in map recipe exists')

    // 1. Save as New from built-in (`id: ''`) -> creates a persisted vault recipe with its own non-builtin ID.
    const created = mapGraphStore.save({
      ...structuredClone(builtin.graph),
      id: '',
      name: 'Volcanic Archipelago',
      description: 'Custom island chain',
      tags: ['island', 'volcanic']
    })
    assert.ok(created.id.startsWith('mapgraph_'), `expected vault id, got ${created.id}`)
    assert.notEqual(created.id, builtin.id)
    assert.equal(created.name, 'Volcanic Archipelago')
    assert.equal(created.description, 'Custom island chain')
    assert.deepEqual(created.tags, ['island', 'volcanic'])
    assert.equal(mapGraphStore.list().length, 1)

    // 2. Overwrite Recipe in place (`id: created.id`) -> updates the exact same recipe file without duplicating.
    const trimmedNodes = created.nodes.slice(0, Math.max(1, created.nodes.length - 1))
    const overwritten = mapGraphStore.save({
      ...structuredClone(created),
      id: created.id,
      name: 'Volcanic Archipelago V2',
      description: 'Updated description',
      tags: ['island', 'volcanic', 'updated'],
      width: 160,
      height: 160,
      nodes: trimmedNodes
    })
    assert.equal(overwritten.id, created.id, 'overwrite must keep the same recipe id')
    assert.equal(mapGraphStore.list().length, 1, 'overwrite must not create a duplicate recipe')

    const reloaded = mapGraphStore.get(created.id)
    assert.ok(reloaded)
    assert.equal(reloaded.name, 'Volcanic Archipelago V2')
    assert.equal(reloaded.description, 'Updated description')
    assert.deepEqual(reloaded.tags, ['island', 'volcanic', 'updated'])
    assert.equal(reloaded.width, 160)
    assert.equal(reloaded.nodes.length, trimmedNodes.length)
    assert.ok((reloaded.updatedAt ?? 0) >= (created.updatedAt ?? 0))

    // 3. Save as New from an existing saved recipe (`id: ''`) -> forks a distinct second recipe, leaving original intact.
    const forked = mapGraphStore.save({
      ...structuredClone(reloaded),
      id: '',
      name: 'Frozen Archipelago',
      width: 256,
      height: 256
    })
    assert.notEqual(forked.id, created.id, 'save-as-new must allocate a distinct id')
    assert.equal(mapGraphStore.list().length, 2)
    assert.equal(mapGraphStore.get(created.id)?.name, 'Volcanic Archipelago V2')
    assert.equal(mapGraphStore.get(created.id)?.width, 160)
    assert.equal(mapGraphStore.get(forked.id)?.name, 'Frozen Archipelago')
    assert.equal(mapGraphStore.get(forked.id)?.width, 256)
  })

  it('graphEvalKey ignores node moves, settings folds, collapse, labels, and metadata, but changes on real graph edits', () => {
    const builtin = mapRecipeRegistry.list()[0]
    assert.ok(builtin)
    const base = structuredClone(builtin.graph)
    const keyOf = (g: typeof base) => graphEvalKey(g, { width: g.width, height: g.height, seed: g.seed })
    const initialKey = keyOf(base)

    // Moving a node, toggling settings fold / collapse / expanded outputs / exposed pin, or renaming must NOT change eval key.
    const uiEdited = structuredClone(base)
    uiEdited.name = 'Renamed Graph'
    uiEdited.description = 'New description'
    uiEdited.tags = ['new-tag']
    uiEdited.nodes[0].x += 250
    uiEdited.nodes[0].y -= 120
    uiEdited.nodes[0].label = 'Custom Label'
    uiEdited.nodes[0].params[SETTINGS_OPEN_KEY] = true
    uiEdited.nodes[0].params[COLLAPSED_KEY] = true
    uiEdited.nodes[0].params[EXPANDED_OUTPUTS_KEY] = ['out']
    uiEdited.nodes[0].params[EXPOSED_PORTS_KEY] = ['out']
    assert.equal(keyOf(uiEdited), initialKey, 'UI-only changes must not trigger re-evaluation')

    // Changing seed, size, or a real node parameter MUST change eval key.
    const seedChanged = { ...structuredClone(base), seed: `${base.seed}-changed` }
    assert.notEqual(keyOf(seedChanged), initialKey)

    const paramChanged = structuredClone(base)
    paramChanged.nodes[0].params.realParam = 42
    assert.notEqual(keyOf(paramChanged), initialKey)
  })

  it('withoutSpace removes a map layer and refuses removing the last one; ejectFromMapLayer moves party/characters to main map', async () => {
    const mainLayer = completeMapLayer('Main', 32, 32)
    const baseMap = {
      id: 'map_eject_test',
      name: 'Test World Map',
      tile: { w: 32, h: 32 },
      tilesets: [],
      layers: [mainLayer],
      updatedAt: Date.now()
    }
    assert.throws(() => withoutSpace(baseMap, mainLayer.id), /last map layer/i)

    const { map: withCave, layer: caveLayer } = withNewSpace(baseMap, 'Cave', 16, 16)
    assert.equal(mapSpaces(withCave).length, 2)
    const stripped = withoutSpace(withCave, caveLayer.id)
    assert.deepEqual(mapSpaces(stripped).map((l) => l.id), [mainLayer.id])

    // Create a world with this 2-layer map and a save where the party stands on the Cave layer
    const world = worlds.create('Eject Test World')
    const createdMap = maps.create(withCave.name, { tile: withCave.tile, layers: withCave.layers })
    const mapId = await addWorldMap(world.id, createdMap.id)
    assert.ok(mapId)
    const save = saves.create(world.id, 'Save 1', false, (blank) => ({
      ...blank,
      party: ['hero_1', 'companion_2'],
      stand: {
        [mapId]: {
          hero_1: { layer: caveLayer.id, at: { x: 64, y: 64 } },
          companion_2: { layer: caveLayer.id, at: { x: 96, y: 64 } },
          townsfolk: { layer: mainLayer.id, at: { x: 120, y: 120 } }
        }
      },
      cameFrom: {
        hero_1: [{ to: { map: mapId, place: 'cave' }, map: mapId, layer: caveLayer.id, at: { x: 64, y: 64 }, place: null }]
      }
    }))

    const res = ejectFromMapLayer(world.id, mapId, caveLayer.id)
    assert.equal(res.ejected, 2)
    assert.equal(res.targetMap, mapId)
    assert.equal(res.targetLayer, mainLayer.id)

    const updated = saves.get(save.id)
    assert.equal(updated.stand[mapId].hero_1.layer, mainLayer.id)
    assert.equal(updated.stand[mapId].companion_2.layer, mainLayer.id)
    assert.equal(updated.stand[mapId].townsfolk.layer, mainLayer.id)
    assert.equal(updated.cameFrom?.hero_1, undefined)
  })

  it('newly created worlds seed starter factions with rank ladders so faction-ranks-v1 does not re-trigger', () => {
    const world = worlds.create('Fresh Faction World')
    const list = factions.list(world.id, 'template')
    assert.ok(list.length > 0, 'starter factions exist')
    for (const f of list) {
      assert.ok(f.ranks && f.ranks.length >= 4, `starter faction "${f.id}" must have ranks`)
    }
    const conv = conversionById('faction-ranks-v1')
    assert.ok(conv)
    assert.equal(conv.inspect(), null, 'faction-ranks-v1 must not trigger on newly created worlds')
  })
})
