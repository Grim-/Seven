import './support/viteGlob'
import assert from 'node:assert/strict'
import test from 'node:test'

await import('../src/shared/game/defs')
const { logicRecipeRegistry } = await import('../src/shared/extensions/logicBoards/recipes')
await import('../src/shared/game/logicBoards/recipes')
const { closeBoardDraft, editBoardDraft, openBoardDraft, useBoardDraft } = await import('../src/renderer/src/components/worlds/boardDraft')

const draft = () => useBoardDraft.getState().draft

test('a recipe opened as a draft is kept nowhere else, and knows whether it was changed', () => {
  const [recipe] = logicRecipeRegistry.list()
  const board = recipe.build('', 'preview')
  openBoardDraft('logic', board)
  assert.equal(draft()?.board, board)
  assert.equal(draft()?.edited, false, 'only looked at: leaving it asks nothing')

  editBoardDraft({ ...board, title: 'Mine' })
  assert.equal(draft()?.board.title, 'Mine')
  assert.equal(draft()?.kind, 'logic')
  assert.equal(draft()?.edited, true)
  assert.notEqual(recipe.build('', 'again').title, 'Mine', 'the recipe stays as it was')

  closeBoardDraft()
  assert.equal(draft(), null)
  editBoardDraft(board)
  assert.equal(draft(), null, 'a late edit does not bring a closed draft back')
})
