import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import './support/viteGlob'

await import('../src/shared/game/components')
await import('../src/shared/game/mapObjectRecipes')
const { mapObjectRecipeRegistry } = await import('../src/shared/extensions/mapObjects/recipes')
const { parseMapObjectRecipe } = await import('../src/shared/graphTypes/mapObjectRecipeDsl')
const { componentClass } = await import('../src/shared/game/core/registry')
type Def = { type: string; comps?: Def[] }

const allTypes = (defs: Def[]): string[] => defs.flatMap((d) => [d.type, ...allTypes(d.comps ?? [])])

describe('.mapobjectrecipe', () => {
  it('reads its three sections, nesting indented pieces inside the one above', () => {
    const res = parseMapObjectRecipe(
      ['[meta]', 'id = keg', 'name = "Keg"', 'tags = loot, starter', '[object]', 'collision = bridge', 'width = 40', 'height = 20', 'footprint = 0, 0.5, 1, 0.5', '[pieces]', 'body base.health=5', 'reaction signal=OnDeath', '  world.rollLoot', 'container'].join('\n')
    )
    assert.deepEqual(res.errors, [])
    const r = res.recipe!
    assert.equal(r.meta.name, 'Keg')
    assert.deepEqual(r.meta.tags, ['loot', 'starter'])
    assert.equal(r.collision, 'bridge')
    assert.deepEqual(r.size, { w: 40, h: 20 })
    assert.deepEqual(r.collisionBox, { x: 0, y: 0.5, w: 1, h: 0.5 })
    assert.deepEqual(r.comps.map((c) => c.type), ['body', 'reaction', 'container'])
    assert.deepEqual(r.comps[0].base, { health: 5 })
    assert.deepEqual((r.comps[1].comps as Def[]).map((c) => c.type), ['world.rollLoot'])
  })

  it('says what is wrong, by line', () => {
    const res = parseMapObjectRecipe('[meta]\nname = X\n[object]\ncollision = lava\n[junk]')
    assert.equal(res.recipe, null)
    assert.deepEqual(res.errors.map((e) => e.line), [4, 5])
  })

  it('every starter is built only from real pieces', () => {
    const recipes = mapObjectRecipeRegistry.list()
    assert.equal(recipes.length, 9)
    for (const recipe of recipes) {
      const built = recipe.build()
      assert.equal(built.image, '')
      assert.ok(built.tags.includes('starter'), recipe.id)
      for (const type of allTypes((built.comps ?? []) as Def[])) assert.ok(componentClass(type), `${recipe.id}: ${type}`)
    }
  })

  it('a built object is its own copy', () => {
    const recipe = mapObjectRecipeRegistry.get('chest')!
    const a = recipe.build()
    a.comps![0].type = 'changed'
    assert.equal(recipe.build().comps![0].type, 'container')
  })
})

describe('Recipe files from Modules', async () => {
  const { contributionKinds, recipeFileId, recipeFileKinds } = await import('../src/shared/extensions/recipeFiles')
  await import('../src/shared/extensions/storyboards/recipes')
  await import('../src/shared/extensions/logicBoards/recipes')

  it('every recipe format declares its own manifest key and file ending', () => {
    assert.deepEqual(
      recipeFileKinds.list().map((k) => [k.id, k.suffix]).sort(),
      [['logicRecipes', '.logicrecipe'], ['mapObjectRecipes', '.mapobjectrecipe'], ['storyRecipes', '.storyrecipe']]
    )
    assert.ok(contributionKinds().includes('mapObjectRecipes'))
    assert.ok(contributionKinds().includes('brushes'))
  })

  it('a .mapobjectrecipe from a Module loads under its owner and unloads with it', () => {
    const kind = recipeFileKinds.get('mapObjectRecipes')!
    kind.load('[meta]\nname = Well\n[object]\ncollision = solid', recipeFileId('objects/old_well.mapobjectrecipe', kind.suffix), 'ext:test')
    assert.equal(mapObjectRecipeRegistry.get('old_well')?.name, 'Well')
    kind.unload('ext:test')
    assert.equal(mapObjectRecipeRegistry.get('old_well'), undefined)
  })

  it('a broken file throws instead of loading', () => {
    assert.throws(() => recipeFileKinds.get('mapObjectRecipes')!.load('[object]\ncollision = lava', 'bad', 'ext:test'))
  })
})
