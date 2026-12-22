import assert from 'node:assert/strict'
import test from 'node:test'
import './support/viteGlob'

// Loaded after the glob hook: Logic Board nodes load their folders.
const { cleanTagList, formatTagList, parseTagList } = await import('../src/shared/tags')
const { formatLogicRecipe, parseLogicRecipe } = await import('../src/shared/graphTypes/logicRecipeDsl')
const { formatStoryRecipe, parseStoryRecipe } = await import('../src/shared/graphTypes/storyRecipeDsl')
const { formatMapRecipeDsl, parseMapRecipeDsl } = await import('../src/shared/graphTypes')
const { formatVfxRecipe, parseVfxRecipe } = await import('../src/shared/graphTypes/vfxRecipeDsl')
const { TextLogicRecipeDef } = await import('../src/shared/extensions/logicBoards/recipes')
const { TextStoryRecipeDef } = await import('../src/shared/extensions/storyboards/recipes')
const { cleanMap } = await import('../src/shared/maps')
const { cleanMapGraph } = await import('../src/shared/mapGraphs')
const { cleanVfxGraph } = await import('../src/shared/vfxGraphs')
await import('../src/shared/game/logicBoards/nodes')
const { logicRecipeRegistry } = await import('../src/shared/extensions/logicBoards/recipes')
const { storyRecipeRegistry } = await import('../src/shared/extensions/storyboards/recipes')
const { mapRecipeRegistry } = await import('../src/shared/extensions/mapGen/recipes')
const { vfxRecipeRegistry } = await import('../src/shared/extensions/vfx/recipes')
await import('../src/shared/game/logicBoards/recipes')
await import('../src/shared/game/storyboards/recipes')
await import('../src/shared/mapGen')
await import('../src/shared/vfx/recipes')

const noNodes = new Map()

test('every built-in recipe has tags', () => {
  const registries = [
    ['logic', logicRecipeRegistry, 13],
    ['story', storyRecipeRegistry, 6],
    ['map', mapRecipeRegistry, 36],
    ['vfx', vfxRecipeRegistry, 19]
  ] as const
  for (const [label, registry, count] of registries) {
    const builtins = registry.list().filter((r) => registry.ownerOf(r.id) === 'builtin')
    assert.equal(builtins.length, count, `${label} built-in count`)
    const untagged = builtins.filter((r) => !r.tags?.length).map((r) => r.id)
    assert.deepEqual(untagged, [], `${label} recipes without tags`)
  }
})

test('tag lists are normalised, de-duplicated and round-trip as text', () => {
  assert.deepEqual(parseTagList(' Trap, hazard ,TRAP,, Piercing'), ['trap', 'hazard', 'piercing'])
  assert.equal(formatTagList(['Fire', 'fire', 'ambient']), 'fire, ambient')
  assert.deepEqual(cleanTagList('trap'), [])
})

test('.logicrecipe tags round-trip and a board built from the recipe keeps them', () => {
  const src = `[meta]
id = t
name = "Tagged"
tags = Trap, hazard

[nodes]
root: logic_root "On Trigger"
`
  const parsed = parseLogicRecipe(src, 't')
  assert.ok(parsed.recipe)
  assert.deepEqual(parsed.recipe.board.tags, ['trap', 'hazard'])
  const again = parseLogicRecipe(formatLogicRecipe(parsed.recipe.board), 't')
  assert.deepEqual(again.recipe?.board.tags, ['trap', 'hazard'])
  const def = new TextLogicRecipeDef(src, 't')
  assert.deepEqual(def.tags, ['trap', 'hazard'])
  assert.deepEqual(def.build('').tags, ['trap', 'hazard'])
})

test('.storyrecipe tags round-trip and a board built from the recipe keeps them', () => {
  const src = `[meta]
id = s
name = "Tagged Scene"
tags = prelude, choice

[nodes]
start: scene "Start" text="Hello"
`
  const parsed = parseStoryRecipe(src, 's')
  assert.ok(parsed.recipe, JSON.stringify(parsed.errors))
  assert.deepEqual(parsed.recipe.board.tags, ['prelude', 'choice'])
  const again = parseStoryRecipe(formatStoryRecipe(parsed.recipe.board), 's')
  assert.deepEqual(again.recipe?.board.tags, ['prelude', 'choice'])
  assert.deepEqual(new TextStoryRecipeDef(src, 's').build('').tags, ['prelude', 'choice'])
})

test('.maprecipe tags round-trip through the graph; saved maps and graphs keep tags', () => {
  const parsed = parseMapRecipeDsl(`[meta]
id = m
name = Frost Isle
tags = island, Frost
size = 32

[nodes]
n_root = root(size=[32, 32])
`)
  assert.ok(parsed.recipe, JSON.stringify(parsed.errors))
  assert.deepEqual(parsed.recipe.meta.tags, ['island', 'frost'])
  assert.deepEqual(parsed.recipe.graph.tags, ['island', 'frost'])
  const again = parseMapRecipeDsl(formatMapRecipeDsl(parsed.recipe.graph))
  assert.deepEqual(again.recipe?.meta.tags, ['island', 'frost'])
  assert.deepEqual(cleanMapGraph({ ...parsed.recipe.graph })?.tags, ['island', 'frost'])
  assert.deepEqual(cleanMap({ name: 'Isle', tags: ['Island', 'island'] }, 'isle').tags, ['island'])
  assert.equal(cleanMap({ name: 'Plain' }, 'plain').tags, undefined)
})

test('.vfxrecipe tags round-trip through the graph; saved effects keep tags', () => {
  const parsed = parseVfxRecipe(`[meta]
id = v
name = Spark
tags = impact, Fire

[nodes]
`, noNodes)
  assert.ok(parsed.recipe, JSON.stringify(parsed.errors))
  assert.deepEqual(parsed.recipe.graph.tags, ['impact', 'fire'])
  const again = parseVfxRecipe(formatVfxRecipe(parsed.recipe.graph, noNodes), noNodes)
  assert.deepEqual(again.recipe?.graph.tags, ['impact', 'fire'])
  assert.deepEqual(cleanVfxGraph({ ...parsed.recipe.graph })?.tags, ['impact', 'fire'])
})
