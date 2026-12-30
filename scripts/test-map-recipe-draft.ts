import './support/viteGlob'
import assert from 'node:assert/strict'
import test from 'node:test'

const { mapRecipeRegistry } = await import('../src/shared/mapGen')
const { graphAtSize } = await import('../src/shared/mapGen/nodes/graph')
const { changedFromRecipe, closeMapRecipeDraft, editMapRecipeDraft, openMapRecipeDraft, useMapRecipeDraft } = await import(
  '../src/renderer/src/components/maps/generator/mapRecipeDraft'
)

const defs = mapRecipeRegistry.list()
const recipes = defs.map((r) => r.graph)

test('every recipe opened at a chosen size, moved about or reseeded, counts as only looked at', () => {
  assert.ok(defs.length)
  for (const { id, graph } of defs) {
    assert.equal(graph.id, id, 'the editor finds a recipe by its graph')
    const looked = { ...graphAtSize(graph, { width: 320, height: 96 }), seed: 'other', nodes: graphAtSize(graph, { width: 320, height: 96 }).nodes.map((n) => ({ ...n, x: n.x + 40 })) }
    assert.equal(changedFromRecipe(looked, recipes), false, id)
  }
})

test('a changed recipe, or one that is nobody\'s, is asked about', () => {
  const [graph] = recipes
  assert.equal(changedFromRecipe({ ...graph, name: 'Mine' }, recipes), true)
  assert.equal(changedFromRecipe({ ...graph, nodes: graph.nodes.slice(1) }, recipes), true)
  assert.equal(changedFromRecipe({ ...graph, id: 'gone' }, recipes), true)
})

test('opening another recipe starts the editor over; a late edit does not bring a closed one back', () => {
  const draft = () => useMapRecipeDraft.getState().draft
  openMapRecipeDraft(recipes[0])
  const first = draft()?.opened
  editMapRecipeDraft({ ...recipes[0], name: 'Mine' })
  assert.equal(draft()?.graph.name, 'Mine')
  assert.equal(draft()?.opened, first)
  openMapRecipeDraft(recipes[1])
  assert.notEqual(draft()?.opened, first)
  closeMapRecipeDraft()
  editMapRecipeDraft(recipes[0])
  assert.equal(draft(), null)
})
