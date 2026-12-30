import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import './support/viteGlob'

// Loaded after the glob hook: Logic Board nodes and ports load their folders, and value nodes (Creature, Buff…) are made from the definitions.
await import('../src/shared/game/defs')
const { formatStoryRecipe, parseStoryRecipe } = await import('../src/shared/graphTypes/storyRecipeDsl')
const { formatLogicRecipe, parseLogicRecipe } = await import('../src/shared/graphTypes/logicRecipeDsl')
const { dryRunLogicBoard } = await import('../src/shared/boards/logicDryRun')
const { createMockLogicServices, evaluateLogicBoard } = await import('../src/shared/game/logicBoards/evaluate')
const { storyboardToLogicGraphDoc } = await import('../src/shared/game/logicBoards/graphDoc')
const { TextStoryRecipeDef, registerStoryRecipe, storyRecipeRegistry } = await import('../src/shared/extensions/storyboards/recipes')
const { TextLogicRecipeDef, registerLogicRecipe, logicRecipeRegistry } = await import('../src/shared/extensions/logicBoards/recipes')

const HERE = path.dirname(fileURLToPath(import.meta.url))
const STORY_DIR = path.resolve(HERE, '../src/shared/game/storyboards/recipes/builtin')
const LOGIC_DIR = path.resolve(HERE, '../src/shared/game/logicBoards/recipes/builtin')

test('every built-in .storyrecipe parses cleanly with 0 errors and round-trips losslessly', () => {
  const files = fs.readdirSync(STORY_DIR).filter((f) => f.endsWith('.storyrecipe')).sort()
  assert.ok(files.length >= 4, `Expected at least 4 built-in .storyrecipe files, found ${files.length}`)

  for (const file of files) {
    const raw = fs.readFileSync(path.join(STORY_DIR, file), 'utf8')
    const fallbackId = file.replace(/\.storyrecipe$/i, '')
    const parsed = parseStoryRecipe(raw, fallbackId)

    assert.equal(parsed.errors.length, 0, `${file} parse errors: ${JSON.stringify(parsed.errors)}`)
    assert.equal(parsed.warnings.length, 0, `${file} parse warnings: ${JSON.stringify(parsed.warnings)}`)
    assert.ok(parsed.recipe, `${file} should produce a recipe`)
    assert.equal(parsed.recipe.board.boardKind, 'storyboard', `${file} must stamp boardKind: 'storyboard'`)
    assert.ok(parsed.recipe.board.nodes.length >= 1, `${file} must have at least 1 node`)

    const formatted = formatStoryRecipe(parsed.recipe.board, { meta: parsed.recipe.meta })
    const reparsed = parseStoryRecipe(formatted, fallbackId)
    assert.equal(reparsed.errors.length, 0, `${file} round-trip errors: ${JSON.stringify(reparsed.errors)}`)
    assert.ok(reparsed.recipe, `${file} round-trip must produce a recipe`)
    assert.equal(reparsed.recipe.board.id, parsed.recipe.board.id)
    assert.equal(reparsed.recipe.board.title, parsed.recipe.board.title)
    assert.equal(reparsed.recipe.board.nodes.length, parsed.recipe.board.nodes.length)
    assert.equal(reparsed.recipe.board.edges.length, parsed.recipe.board.edges.length)
    assert.equal(reparsed.recipe.board.entryNodeId, parsed.recipe.board.entryNodeId)
  }
})

test('every built-in .logicrecipe parses cleanly with 0 errors and round-trips losslessly', () => {
  const files = fs.readdirSync(LOGIC_DIR).filter((f) => f.endsWith('.logicrecipe')).sort()
  assert.ok(files.length >= 5, `Expected at least 5 built-in .logicrecipe files, found ${files.length}`)

  for (const file of files) {
    const raw = fs.readFileSync(path.join(LOGIC_DIR, file), 'utf8')
    const fallbackId = file.replace(/\.logicrecipe$/i, '')
    const parsed = parseLogicRecipe(raw, fallbackId)

    assert.equal(parsed.errors.length, 0, `${file} parse errors: ${JSON.stringify(parsed.errors)}`)
    assert.equal(parsed.warnings.length, 0, `${file} parse warnings: ${JSON.stringify(parsed.warnings)}`)
    assert.ok(parsed.recipe, `${file} should produce a recipe`)
    assert.equal(parsed.recipe.board.boardKind, 'logic', `${file} must stamp boardKind: 'logic'`)
    assert.ok(parsed.recipe.board.nodes.length >= 1, `${file} must have at least 1 node`)

    const formatted = formatLogicRecipe(parsed.recipe.board, { meta: parsed.recipe.meta })
    const reparsed = parseLogicRecipe(formatted, fallbackId)
    assert.equal(reparsed.errors.length, 0, `${file} round-trip errors: ${JSON.stringify(reparsed.errors)}`)
    assert.ok(reparsed.recipe, `${file} round-trip must produce a recipe`)
    assert.equal(reparsed.recipe.board.id, parsed.recipe.board.id)
    assert.equal(reparsed.recipe.board.title, parsed.recipe.board.title)
    assert.equal(reparsed.recipe.board.dmCallable, parsed.recipe.board.dmCallable)
    assert.equal(reparsed.recipe.board.nodes.length, parsed.recipe.board.nodes.length)
    assert.equal(reparsed.recipe.board.edges.length, parsed.recipe.board.edges.length)

    const passRun = dryRunLogicBoard(parsed.recipe.board, { passChecks: true })
    const failRun = dryRunLogicBoard(parsed.recipe.board, { passChecks: false })
    assert.equal(passRun.stoppedReason, 'completed', `${file} dry-run (pass) stopped with ${passRun.stoppedReason}`)
    assert.equal(failRun.stoppedReason, 'completed', `${file} dry-run (fail) stopped with ${failRun.stoppedReason}`)
    assert.ok(passRun.steps.length >= 1, `${file} dry-run (pass) produced 0 steps`)
    assert.ok(failRun.steps.length >= 1, `${file} dry-run (fail) produced 0 steps`)
  }
})

test('.logicrecipe preserves explicit multi-port edges (from.outPort -> to.inPort), signals, dmCallable, and inputs', () => {
  const src = `
[meta]
id = alarm_cascade
name = "Alarm Cascade"
category = automation
dmCallable = true
signals = lever_pulled, gate_breached
description = "Multi-port logic recipe test"

[inputs]
actor_id kind=actor label="Triggering Actor"
severity kind=number default="2"

[nodes]
check: skill_check "Alertness" checkId=perception dc=14
damage: trigger_damage "Shock" damageAmount=12 damageType=lightning

[edges]
check.fail -> damage.exec_in "On Failed Save"
`
  const parsed = parseLogicRecipe(src)
  assert.equal(parsed.errors.length, 0, JSON.stringify(parsed.errors))
  assert.ok(parsed.recipe)
  const { board } = parsed.recipe
  assert.equal(board.boardKind, 'logic')
  assert.equal(board.dmCallable, true)
  assert.deepEqual(board.trigger.signals, ['lever_pulled', 'gate_breached'])
  assert.equal(board.inputs?.length, 2)
  assert.equal(board.inputs?.[1].kind, 'number')
  assert.equal(board.edges[0].fromPort, 'fail')
  assert.equal(board.edges[0].toPort, 'exec_in')
  assert.equal(board.edges[0].label, 'On Failed Save')

  const round = parseLogicRecipe(formatLogicRecipe(board))
  assert.equal(round.errors.length, 0)
  assert.equal(round.recipe?.board.edges[0].toPort, 'exec_in')
  assert.deepEqual(round.recipe?.board.trigger.signals, ['lever_pulled', 'gate_breached'])
  assert.equal(round.recipe?.board.dmCallable, true)
})

test('a Test Run says what a node could not do', () => {
  const src = `
[meta]
id = no_foe
name = "No Foe"

[nodes]
root: logic_root "On Trigger"
fight: logic_start_combat "Fight"

[edges]
root.exec -> fight.exec
root.triggerer -> fight.target
`
  const said = dryRunLogicBoard(parseLogicRecipe(src, 'no_foe').recipe!.board)
  assert.deepEqual(said.issues, [{ nodeId: 'fight', message: 'Start Combat has no Creature picked' }])
})

test('the locked vault opens with the key, else by picking the lock, else shocks', () => {
  const board = parseLogicRecipe(fs.readFileSync(path.join(LOGIC_DIR, 'poc_locked_vault.logicrecipe'), 'utf8'), 'vault').recipe!.board
  const ran = (hasKey: boolean, passChecks: boolean): string[] => {
    const services = { ...createMockLogicServices({ passChecks }).services, hasItem: () => hasKey }
    const boardInputs = { key_item: { kind: 'ref' as const, refType: 'item', id: 'brass_key' } }
    return evaluateLogicBoard(storyboardToLogicGraphDoc(board), { triggererId: 'goblin', worldId: 'w1', activeMapRef: 'world:w1:town', boardId: board.id, boardInputs, services, seed: 3 }).steps.map((s) => s.nodeId)
  }
  const key = ran(true, false)
  assert.ok(key.includes('gold') && !key.includes('pick_lock') && !key.includes('shock'))
  const picked = ran(false, true)
  assert.ok(picked.includes('pick_lock') && picked.includes('gold') && !picked.includes('shock'))
  const failed = ran(false, false)
  assert.ok(failed.includes('shock') && !failed.includes('gold'))
})

test('storyRecipeRegistry and logicRecipeRegistry stay strictly isolated', () => {
  const storySrc = fs.readFileSync(path.join(STORY_DIR, 'scene_prelude.storyrecipe'), 'utf8')
  const logicSrc = fs.readFileSync(path.join(LOGIC_DIR, 'skill_check.logicrecipe'), 'utf8')

  const disposeStory = registerStoryRecipe(new TextStoryRecipeDef(storySrc, 'test_story'), 'test:owner')
  const disposeLogic = registerLogicRecipe(new TextLogicRecipeDef(logicSrc, 'test_logic'), 'test:owner')

  try {
    assert.ok(storyRecipeRegistry.get('prelude'))
    assert.equal(logicRecipeRegistry.get('prelude'), undefined)
    assert.ok(logicRecipeRegistry.get('action'))
    assert.equal(storyRecipeRegistry.get('action'), undefined)

    const builtStory = storyRecipeRegistry.get('prelude')!.build('w1', 'my_story', 'My Story')
    const builtLogic = logicRecipeRegistry.get('action')!.build('w1', 'my_logic', 'My Logic')
    assert.equal(builtStory.boardKind, 'storyboard')
    assert.equal(builtLogic.boardKind, 'logic')
    assert.equal(builtStory.worldId, 'w1')
    assert.equal(builtLogic.worldId, 'w1')
  } finally {
    disposeStory()
    disposeLogic()
  }
})

test('malformed recipes return structured line-numbered errors and block __proto__ injection', () => {
  const badStory = `
[unknown_section]
foo = bar

[nodes]
a: scene_line "A" __proto__=polluted

[edges]
a -> missing_node
`
  const sRes = parseStoryRecipe(badStory)
  assert.equal(sRes.recipe, null)
  assert.ok(sRes.errors.some((e) => e.message.includes('Unknown section')))
  assert.ok(sRes.errors.some((e) => e.message.includes('Forbidden property')))
  assert.ok(sRes.errors.some((e) => e.message.includes('unknown target node')))

  const badLogic = `
[meta]
constructor = hacked

[nodes]
n1: trigger_heal "Heal"

[edges]
ghost.out -> n1.in
`
  const lRes = parseLogicRecipe(badLogic)
  assert.equal(lRes.recipe, null)
  assert.ok(lRes.errors.some((e) => e.message.includes('Forbidden key')))
  assert.ok(lRes.errors.some((e) => e.message.includes('unknown source node')))
})
