import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { cleanBattleArena, cleanBattleRecord } from '../src/shared/game/state/battle'
import {
  CRUCIBLE_ARENA_RECIPES,
  CRUCIBLE_BOSS_INTERVAL,
  CRUCIBLE_MAX_FLOORS,
  CRUCIBLE_SANCTUARY_INTERVAL,
  crucibleFloorPlan
} from '../src/shared/game/crucibleSpire'
import { evaluateGraph, MAP_GRAPH_KIND, parseMapRecipeDsl } from '../src/shared/graphTypes'
import { mapNodeRegistry } from '../src/shared/extensions/mapGen/nodes'
import '../src/shared/mapGen/materials/stoneFloor'
import '../src/shared/mapGen/materials/rock'
import '../src/shared/mapGen/materials/sand'
import '../src/shared/mapGen/materials/lava'
import '../src/shared/mapGen/materials/snow'
import '../src/shared/mapGen/materials/ice'
import '../src/shared/mapGen/materials/seaWater'
import '../src/shared/mapGen/nodes/defs/MapRootNode'
import '../src/shared/mapGen/nodes/defs/NumberValueNode'
import '../src/shared/mapGen/nodes/defs/FillMapNode'
import '../src/shared/mapGen/nodes/defs/BlobStampNode'
import '../src/shared/mapGen/nodes/defs/PlaceStampNode'
import '../src/shared/mapGen/nodes/defs/MapOutputNode'
import { mapGraphResult } from '../src/shared/mapGen/nodes/result'
import { numberValue } from '../src/shared/graphTypes'
import './support/viteGlob'

// Loaded after the glob hook: Logic Board nodes and ports load their folders.
const { evaluateLogicBoard, createMockLogicServices } = await import('../src/shared/game/logicBoards/evaluate')
const { storyboardToLogicGraphDoc } = await import('../src/shared/game/logicBoards/graphDoc')
const { parseLogicRecipe } = await import('../src/shared/graphTypes/logicRecipeDsl')

describe('Battle Arena & Crucible Spire POC', () => {
  it('cleans and round-trips BattleRecord.arena with spectators and board hooks', () => {
    const cleaned = cleanBattleRecord({
      id: 'b_1',
      map: 'map_sanctuary',
      round: 2,
      activeIndex: 0,
      status: 'active',
      queue: [{ id: 'hero', kind: 'sheet', faction: 'party', side: 'party', initiative: 14 }],
      economy: { actionUsed: false, bonusActionUsed: false, reactionUsedBy: {} },
      logs: [],
      arena: {
        recipeId: 'builtin:arena:lava-crucible',
        seed: 7919,
        floor: 10,
        title: 'BOSS · Molten Crucible',
        sourceBoardId: 'crucible_tower_floor',
        sourceNodeId: 'fight',
        spectators: [
          { id: 'lyra', name: 'Lyra Ashblade', seat: 'north', cheers: ['FINISH THEM!'] },
          { id: 'toren', name: 'Toren Ironhand', seat: 'east' },
          { id: 'bad_seat', name: 'Watcher', seat: 'ceiling' }
        ]
      }
    })
    assert.ok(cleaned)
    assert.ok(cleaned.arena)
    assert.equal(cleaned.arena.recipeId, 'builtin:arena:lava-crucible')
    assert.equal(cleaned.arena.seed, 7919)
    assert.equal(cleaned.arena.floor, 10)
    assert.equal(cleaned.arena.sourceBoardId, 'crucible_tower_floor')
    assert.equal(cleaned.arena.sourceNodeId, 'fight')
    assert.equal(cleaned.arena.spectators?.length, 3)
    assert.equal(cleaned.arena.spectators?.[2]?.seat, 'north')
    assert.equal(cleanBattleArena({ recipeId: '' }), null)
  })

  it('deterministically evaluates all 4 Arena .maprecipe presets with multi-tile geometry', async () => {
    const recipesDir = path.resolve('src/shared/mapGen/recipes')
    const files = [
      'arena-colosseum.maprecipe',
      'arena-lava-crucible.maprecipe',
      'arena-frost-ring.maprecipe',
      'arena-sky-spire.maprecipe'
    ]
    for (const file of files) {
      const raw = fs.readFileSync(path.join(recipesDir, file), 'utf8')
      const parsed = parseMapRecipeDsl(raw, mapNodeRegistry)
      assert.equal(parsed.errors.length, 0, `${file} DSL errors: ${JSON.stringify(parsed.errors)}`)
      assert.ok(parsed.recipe, `${file} must parse into a recipe`)
      const run = await evaluateGraph(parsed.recipe.graph, mapNodeRegistry, MAP_GRAPH_KIND, {
        width: 36,
        height: 22,
        seed: 4242,
        maxSide: 36
      })
      const out = mapGraphResult(parsed.recipe.graph, run)
      const issues = [...run.nodes.values()].flatMap((r) => r.issues)
      assert.ok(out, `${file} must produce a map output (nodes=${mapNodeRegistry.list().length}, issues=${JSON.stringify(issues)})`)
      assert.equal(out.map.width, 36)
      assert.equal(out.map.height, 22)
      const distinct = new Set<number>()
      for (let i = 0; i < out.map.tiles.length; i++) distinct.add(out.map.tiles[i])
      assert.ok(distinct.size >= 3, `${file} must have >= 3 distinct tile materials (got ${distinct.size})`)
    }
  })

  it('registers logic_start_arena_battle with On Victory & On Defeat exec outputs and resumes cleanly', () => {
    const raw = fs.readFileSync(
      path.resolve('src/shared/game/logicBoards/recipes/builtin/crucible_tower_floor.logicrecipe'),
      'utf8'
    )
    const parsed = parseLogicRecipe(raw, 'crucible_tower_floor')
    assert.equal(parsed.errors.length, 0, `DSL errors: ${JSON.stringify(parsed.errors)}`)
    assert.ok(parsed.recipe)

    const doc = storyboardToLogicGraphDoc(parsed.recipe.board)
    const { services, flags, log } = createMockLogicServices({ flags: { spire_floor: 5 } })

    // Resume directly from fight.onVictory on Floor 5 -> advances to Floor 6 and returns to Sanctuary
    const res = evaluateLogicBoard(doc, {
      services,
      resumeFrom: {
        nodeId: 'fight',
        port: 'onVictory',
        outputs: { floorOut: numberValue('int', [5]), xp: numberValue('int', [250]), gold: numberValue('int', [100]) }
      }
    })
    assert.equal(res.issues.length, 0)
    assert.equal(flags.spire_floor, 6)
    assert.ok(log.some((l) => l.includes('Sanctuary Hall')))

    // Resume directly from fight.onDefeat
    const def = evaluateLogicBoard(doc, {
      services,
      resumeFrom: {
        nodeId: 'fight',
        port: 'onDefeat',
        outputs: { floorOut: numberValue('int', [5]), xp: numberValue('int', [0]), gold: numberValue('int', [0]) }
      }
    })
    assert.equal(def.issues.length, 0)
    assert.equal(flags.spire_streak, 0)
  })

  it('computes Crucible Spire floor progression cleanly across Floors 1..100', () => {
    const seenRecipes = new Set<string>()
    for (let f = 1; f <= CRUCIBLE_MAX_FLOORS; f++) {
      const plan = crucibleFloorPlan(f)
      assert.equal(plan.floor, f)
      assert.equal(plan.isBossFloor, f % CRUCIBLE_BOSS_INTERVAL === 0)
      assert.equal(plan.isSanctuaryAfter, f % CRUCIBLE_SANCTUARY_INTERVAL === 0)
      assert.ok(plan.seed > 0)
      seenRecipes.add(plan.recipeId)
      if (plan.isBossFloor) {
        assert.equal(plan.enemyCount, 1)
        assert.ok(plan.title.startsWith('BOSS · '))
      }
    }
    assert.equal(seenRecipes.size, CRUCIBLE_ARENA_RECIPES.length)
  })
})
