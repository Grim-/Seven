import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import './support/viteGlob'

await import('../src/shared/game/components')
await import('../src/shared/game/mapObjectRecipes')
const { mapObjectRecipeRegistry } = await import('../src/shared/extensions/mapObjects/recipes')
const { parseMapObjectRecipe } = await import('../src/shared/graphTypes/mapObjectRecipeDsl')
const { componentClass, createComponent } = await import('../src/shared/game/core/registry')
const { GameEntity } = await import('../src/shared/game/core/GameEntity')
import type { Catalog } from '../src/shared/game/core/catalog'
type Def = { type: string; comps?: Def[]; [key: string]: unknown }

const stubCatalog = {
  stat: () => null,
  stats: () => [],
  damageType: () => null,
  collisionType: () => null,
  collisionTypes: () => [],
  terrainType: () => null,
  terrainTypes: () => [],
  formula: () => null,
  ruleset: () => null,
  time: () => null,
  times: () => [],
  check: () => null,
  checks: () => [],
  slot: () => null,
  slots: () => [],
  template: () => null,
  entity: () => null
} as Catalog

const allTypes = (defs: Def[]): string[] => defs.flatMap((d) => [d.type, ...allTypes(d.comps ?? [])])

/** Verifies every piece in a component tree can actually be created and attached to its host (`canApply === true`). */
function assertAttachable(recipeId: string, defs: readonly Def[], host: InstanceType<typeof GameEntity> | ReturnType<typeof createComponent>): void {
  for (const def of defs) {
    const { comps, ...flat } = def
    const comp = createComponent(flat as Def)
    assert.ok(comp, `${recipeId}: unknown piece "${def.type}"`)
    const ok = comp.canApply(host as never)
    assert.equal(ok, true, `${recipeId}: "${def.type}" cannot attach to ${host instanceof GameEntity ? 'entity' : host?.type}: ${String(ok)}`)
    assert.equal((host as { add: (c: unknown) => boolean }).add(comp), true, `${recipeId}: add("${def.type}") failed`)
    if (Array.isArray(comps) && comps.length) assertAttachable(recipeId, comps, comp)
  }
}

describe('.mapobjectrecipe', () => {
  it('reads its four sections, nesting indented pieces inside the one above', () => {
    const res = parseMapObjectRecipe(
      [
        '[meta]',
        'id = keg',
        'name = "Keg"',
        'tags = loot, starter',
        '[object]',
        'collision = bridge',
        'width = 40',
        'height = 20',
        'footprint = 0, 0.5, 1, 0.5',
        '[states]',
        'broken name="Broken" collision="" opacity=0.4',
        '[pieces]',
        'body base.health=5',
        'traits',
        '  trait id=keg_loot label="Splinters"',
        '    reaction signal=OnDeath target=source',
        '      world.rollLoot',
        'container'
      ].join('\n')
    )
    assert.deepEqual(res.errors, [])
    const r = res.recipe!
    assert.equal(r.meta.name, 'Keg')
    assert.deepEqual(r.meta.tags, ['loot', 'starter'])
    assert.equal(r.collision, 'bridge')
    assert.deepEqual(r.size, { w: 40, h: 20 })
    assert.deepEqual(r.collisionBox, { x: 0, y: 0.5, w: 1, h: 0.5 })
    assert.deepEqual(r.states, [{ id: 'broken', flag: 'broken', name: 'Broken', collision: '', opacity: 0.4 }])
    assert.deepEqual(r.comps.map((c) => c.type), ['body', 'traits', 'container'])
    assert.deepEqual(r.comps[0].base, { health: 5 })
    const trait = (r.comps[1].comps as Def[])[0]
    assert.equal(trait.type, 'trait')
    const reaction = (trait.comps as Def[])[0]
    assert.equal(reaction.type, 'reaction')
    assert.deepEqual((reaction.comps as Def[]).map((c) => c.type), ['world.rollLoot'])
  })

  it('says what is wrong, by line', () => {
    const res = parseMapObjectRecipe('[meta]\nname = X\n[object]\nwidth = -4\n[states]\nbroken opacity=5\n[junk]')
    assert.equal(res.recipe, null)
    assert.deepEqual(res.errors.map((e) => e.line), [4, 6, 7])
  })

  it('every starter is built only from real pieces that cleanly attach to an entity', () => {
    const recipes = mapObjectRecipeRegistry.list()
    assert.equal(recipes.length, 26)
    for (const recipe of recipes) {
      const built = recipe.build()
      assert.equal(built.image, '')
      assert.ok(built.tags.includes('starter'), recipe.id)
      for (const type of allTypes((built.comps ?? []) as Def[])) assert.ok(componentClass(type), `${recipe.id}: ${type}`)
      const entity = new GameEntity(built.id, { kind: 'map_object', id: built.id }, built.name, stubCatalog)
      entity.description = built.description
      assertAttachable(recipe.id, (built.comps ?? []) as Def[], entity)
    }
  })

  it('starter recipes wire states, passages, and diegetic views cleanly', () => {
    const door = mapObjectRecipeRegistry.get('locked_door')!.build()
    assert.equal(door.states?.[0]?.flag, 'unlocked')
    assert.equal(door.states?.[0]?.collision, '')

    const barrel = mapObjectRecipeRegistry.get('breakable_barrel')!.build()
    assert.equal(barrel.states?.[0]?.flag, 'broken')
    assert.equal(barrel.states?.[0]?.collision, '')

    const wall = mapObjectRecipeRegistry.get('destructible_wall')!.build()
    assert.equal(wall.states?.[0]?.flag, 'cleared')
    assert.equal(wall.states?.[0]?.collision, '')
    assert.equal(wall.states?.[0]?.visible, false)

    const cave = mapObjectRecipeRegistry.get('cave_entrance')!.build()
    assert.equal(cave.comps?.[0]?.type, 'world.passage')

    const stairs = mapObjectRecipeRegistry.get('stairs')!.build()
    assert.equal(stairs.comps?.[0]?.type, 'world.passage')
    assert.equal(stairs.comps?.[0]?.mode, 'layer')

    const sceneEntrance = mapObjectRecipeRegistry.get('scene_entrance')!.build()
    assert.equal(sceneEntrance.comps?.[0]?.type, 'world.passage')
    assert.equal(sceneEntrance.comps?.[0]?.mode, 'scene')

    const portal = mapObjectRecipeRegistry.get('world_portal')!.build()
    assert.equal(portal.comps?.[0]?.type, 'world.passage')
    assert.equal(portal.comps?.[0]?.mode, 'world')

    const bridge = mapObjectRecipeRegistry.get('bridge')!.build()
    assert.equal(bridge.collision, 'always')

    const sign = mapObjectRecipeRegistry.get('signpost')!.build()
    assert.ok(String(sign.comps?.[0]?.message ?? '').trim().length > 0)

    const worldMap = mapObjectRecipeRegistry.get('world_map')!.build()
    assert.equal(worldMap.comps?.[0]?.type, 'world_map')
    assert.equal(worldMap.comps?.[0]?.revealsAll, true)

    const stone = mapObjectRecipeRegistry.get('sending_stone')!.build()
    assert.equal(stone.comps?.[0]?.type, 'communicator')

    const plaque = mapObjectRecipeRegistry.get('lore_plaque')!.build()
    assert.equal(plaque.comps ?? undefined, undefined)
    assert.ok(plaque.description.length > 0)
  })

  it('a built object is its own copy', () => {
    const recipe = mapObjectRecipeRegistry.get('chest')!
    const a = recipe.build()
    a.comps![0].type = 'changed'
    assert.equal(recipe.build().comps![0].type, 'container')
  })
})

describe('Recipe files from Modules', async () => {
  const { recipeFileId, recipeFileKinds } = await import('../src/shared/extensions/recipeFiles')
  const { contributionKinds } = await import('../src/shared/extensions/contributions')

  it('every recipe format declares its own manifest key and file ending', () => {
    assert.deepEqual(
      recipeFileKinds.list().map((k) => [k.id, k.suffix]).sort(),
      [['logicRecipes', '.logicrecipe'], ['mapObjectRecipes', '.mapobjectrecipe'], ['storyRecipes', '.storyrecipe']]
    )
    assert.deepEqual(
      [...contributionKinds()].sort(),
      ['brushes', 'canvasTools', 'logicRecipes', 'mapGenerators', 'mapObjectRecipes', 'nodes', 'storyRecipes', 'tilesets', 'vfx']
    )
  })

  it('a .mapobjectrecipe from a Module loads under its owner and unloads with it', () => {
    const kind = recipeFileKinds.get('mapObjectRecipes')!
    kind.load('[meta]\nname = Well\n[object]\ncollision = wall', recipeFileId('objects/old_well.mapobjectrecipe', kind.suffix), 'ext:test')
    assert.equal(mapObjectRecipeRegistry.get('old_well')?.name, 'Well')
    kind.unload('ext:test')
    assert.equal(mapObjectRecipeRegistry.get('old_well'), undefined)
  })

  it('a broken file throws instead of loading', () => {
    assert.throws(() => recipeFileKinds.get('mapObjectRecipes')!.load('[object]\nwidth = -4', 'bad', 'ext:test'))
  })
})
