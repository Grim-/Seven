import assert from 'node:assert/strict'
import test from 'node:test'
import './support/viteGlob'

// Loaded after the glob hook: Logic Board nodes and ports load their folders, game definitions bring their ports.
await import('../src/shared/game/defs')
const { graphTypeRegistry, makeNodeProperty, nodeInputs, propertyTypes, valueNodeFor } = await import('../src/shared/graphTypes')
const { logicNodeRegistry } = await import('../src/shared/game/logicBoards/nodes')
const { logicNodesAmong } = await import('../src/shared/extensions/logicBoards/nodes')
const { createMockLogicServices, evaluateLogicBoard } = await import('../src/shared/game/logicBoards/evaluate')
const { applyLogicGraphDoc, storyboardToLogicGraphDoc } = await import('../src/shared/game/logicBoards/graphDoc')
const { formatLogicRecipe, parseLogicRecipe } = await import('../src/shared/graphTypes/logicRecipeDsl')
const { boardExportRefs, cleanStoryboard } = await import('../src/shared/game/storyboards')
const { cleanBattleArena } = await import('../src/shared/game/state/battle')

type Given = Record<string, import('../src/shared/graphTypes').GraphValue>
type Board = import('../src/shared/game/storyboards').Storyboard
type PieceRun = import('../src/shared/extensions/logicBoards/nodes').PieceRun

const read = (text: string): Board => {
  const parsed = parseLogicRecipe(text)
  assert.deepEqual(parsed.errors, [])
  assert.ok(parsed.recipe)
  return parsed.recipe.board
}

const TRAP = `[meta]
id = trap
name = "Trap"

[properties]
harm = int(value=4, span={ min: 0, max: 20 }) name="Harm" section="Trap" hint="How much it hurts" exposed=true
kept = string(value="hidden") name="Kept"
loot = item(value=silver_dagger) name="Loot"

[nodes]
root: logic_root "On Trigger"
harm: logic_int "Harm" property=harm
hit: logic_deal_damage "Hit"

[edges]
root.exec -> hit.exec
root.triggerer -> hit.target
harm.value -> hit.amount
`

const CALLER = `[meta]
id = caller
name = "Caller"

[nodes]
root: logic_root "On Trigger"
call: logic_call_board "Call" in:board=trap in:set:harm=9

[edges]
root.exec -> call.exec
`

const run = (board: Board, more: { boardInputs?: Given; boards?: Board[]; services?: object } = {}) => {
  const dealt: number[] = []
  const called: { id: string; given: Given }[] = []
  const mock = createMockLogicServices().services
  const services = {
    ...mock,
    runPieces: (ran: PieceRun) => {
      dealt.push(...ran.defs.map((def) => Number(def.amount)))
      return mock.runPieces(ran)
    },
    callLogicBoard: (id: string, given: Given) => {
      called.push({ id, given })
      return { ok: true, summary: '' }
    }
  }
  const res = evaluateLogicBoard(storyboardToLogicGraphDoc(board), {
    triggererId: 'goblin',
    boardInputs: more.boardInputs,
    boards: (id) => more.boards?.find((b) => b.id === id) ?? null,
    services
  })
  return { dealt, called, issues: res.issues }
}

test('a Logic Board can have a property of every type it has a Value node for', () => {
  const defs = logicNodeRegistry.list()
  const types = new Set(propertyTypes(defs).map((t) => t.id))
  for (const type of graphTypeRegistry.list()) {
    if (!type.valueNode) continue
    assert.ok(types.has(type.id), `no property of type ${type.id}`)
    assert.equal(valueNodeFor(defs, type.id)?.id, type.valueNode.id)
    assert.ok(type.inline, `${type.id} cannot read a kept value`)
  }
  for (const id of ['float', 'int', 'bool', 'string', 'vec2', 'entity', 'item', 'mapRef', 'place', 'logicBoard']) assert.ok(types.has(id), id)
})

test('a bound Value node has no input, is named after its property and gives its value', () => {
  const board = read(TRAP)
  const doc = storyboardToLogicGraphDoc(board)
  const node = doc.nodes.find((n) => n.id === 'harm')!
  const def = logicNodeRegistry.get(node.kind)!
  assert.deepEqual(nodeInputs(def, node.params), [])
  assert.equal(def.titleFor?.(node.params, doc), 'Harm')
  assert.deepEqual(run(board), { dealt: [4], called: [], issues: [] })
})

test('what runs a board sets its exposed properties, and only those', () => {
  const given = graphTypeRegistry.get('int')!.inline!(11)!
  assert.deepEqual(run(read(TRAP), { boardInputs: { harm: given } }).dealt, [11])
  assert.deepEqual(run(read(TRAP.replace(' exposed=true', '')), { boardInputs: { harm: given } }).dealt, [4])
})

test('a Value node bound to a property that is gone says so', () => {
  const board = read(TRAP)
  const { issues } = run({ ...board, properties: [] })
  assert.match(issues[0]?.message ?? '', /property is gone/)
})

test('Call Logic Board shows the exposed properties of the board picked and gives them to it', () => {
  const trap = read(TRAP)
  const caller = read(CALLER)
  const call = storyboardToLogicGraphDoc(caller).nodes.find((n) => n.id === 'call')!
  const def = logicNodesAmong((id) => (id === 'trap' ? trap : null)).get(call.kind)!
  assert.deepEqual(nodeInputs(def, call.params).map((i) => i.id), ['exec', 'board', 'set:harm'])
  const { called } = run(caller, { boards: [trap] })
  assert.equal(called[0]?.id, 'trap')
  assert.deepEqual(Object.keys(called[0].given), ['harm'])
  assert.deepEqual(run(trap, { boardInputs: called[0].given }).dealt, [9])
})

test('a Value node made into a property gives the same value as before', () => {
  const board = read(TRAP.replace('harm: logic_int "Harm" property=harm', 'harm: logic_int "Harm" in:value=6'))
  assert.deepEqual(run(board).dealt, [6])
  const doc = storyboardToLogicGraphDoc(board)
  const node = doc.nodes.find((n) => n.id === 'harm')!
  const value = logicNodeRegistry.get(node.kind)!.heldValue?.(node.params)
  const made = makeNodeProperty(doc, 'harm', { name: 'Bite', type: 'int', value })
  assert.deepEqual(run(applyLogicGraphDoc(board, { ...doc, ...made.graph })).dealt, [6])
})

test('properties survive the editor, saving and recipe text', () => {
  const board = read(TRAP)
  assert.equal(board.properties?.length, 3)
  const edited = applyLogicGraphDoc(board, storyboardToLogicGraphDoc(board))
  assert.deepEqual(edited.properties, board.properties)
  const saved = cleanStoryboard(JSON.parse(JSON.stringify(edited)), 'w')
  assert.deepEqual(saved?.properties, board.properties)
  assert.deepEqual(run(saved!).dealt, [4])
  const again = read(formatLogicRecipe(board))
  assert.deepEqual(again.properties, board.properties)
  assert.deepEqual(run(again).dealt, [4])
})

test('a Storyboard never keeps properties', () => {
  const board = cleanStoryboard({ ...read(TRAP), boardKind: 'story', nodes: [{ id: 'a', kind: 'scene', title: 'A', x: 0, y: 0, data: {} }], edges: [], entryNodeId: 'a' }, 'w')
  assert.ok(board)
  assert.equal('properties' in board, false)
})

test('an entry a property holds goes along with the board', () => {
  const refs = boardExportRefs(read(TRAP), { world: 'w' }, () => assert.fail('no node here has a setting of its own'))
  assert.ok(refs.some((r) => r.id === 'silver_dagger'))
})

test('a battle keeps what the board that started it was given', () => {
  const given = { harm: graphTypeRegistry.get('int')!.inline!(7)! }
  const kept = cleanBattleArena(JSON.parse(JSON.stringify({ recipeId: 'arena', seed: 1, sourceBoardId: 'trap', sourceNodeId: 'n', sourceInputs: { ...given, bad: 3 } })))
  assert.deepEqual(kept?.sourceInputs, given)
})
