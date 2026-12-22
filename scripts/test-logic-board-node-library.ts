import assert from 'node:assert/strict'
import test from 'node:test'
import './support/viteGlob'

// Loaded after the glob hook: Logic Board nodes and ports load their folders. Game definitions
// bring their ports (Items, Abilities…), as in the app.
const { graphTypeRegistry, resolveWire } = await import('../src/shared/graphTypes')
const { logicNodePlacementIssue, logicNodeRegistry } = await import('../src/shared/game/logicBoards/nodes')
const { createMockLogicServices, evaluateLogicBoard } = await import('../src/shared/game/logicBoards/evaluate')
const { storyboardToLogicGraphDoc } = await import('../src/shared/game/logicBoards/graphDoc')
const { parseLogicRecipe } = await import('../src/shared/graphTypes/logicRecipeDsl')
const { defTypes } = await import('../src/shared/game/defs')

test('every Logic Board node is listed under a registered group and subgroup', () => {
  for (const def of logicNodeRegistry.list()) {
    assert.equal(logicNodePlacementIssue(def), null)
  }
})

test('every game definition type with a port has a port type and a Value node', () => {
  const withPort = defTypes().filter((d) => d.port)
  assert.ok(withPort.length > 0)
  for (const def of withPort) {
    const port = def.port!
    const type = graphTypeRegistry.get(port.type)
    assert.ok(type, `${def.type} has no port type "${port.type}"`)
    assert.equal(type.widget, `gameDef:${def.type}`)
    assert.ok(logicNodeRegistry.has(port.node), `${def.type} has no Value node "${port.node}"`)
  }
})

test('every graph type asking for a Value node has one, of its own type, under Inputs', () => {
  for (const type of graphTypeRegistry.list()) {
    if (!type.valueNode) continue
    const node = logicNodeRegistry.get(type.valueNode.id)
    assert.ok(node, `${type.id} has no Value node "${type.valueNode.id}"`)
    assert.equal(node.outputs[0]?.type.type, type.id)
    assert.equal(node.groupId, 'inputs')
  }
})

test('stored Value node ids from before the generated nodes still resolve', () => {
  for (const id of ['logic_float', 'logic_int', 'logic_bool', 'logic_string', 'logic_vec2', 'logic_vec3', 'logic_damage_type', 'logic_item_ref', 'logic_buff_ref', 'logic_creature_ref', 'logic_loot_table_ref', 'logic_biome_ref', 'logic_weather_ref', 'logic_mood_ref', 'logic_map_ref', 'logic_map_graph_ref', 'logic_faction_ref', 'logic_place_ref', 'logic_storyboard_ref']) {
    assert.ok(logicNodeRegistry.has(id), `missing ${id}`)
  }
})

test('definition types are listed in their own order', () => {
  const orders = defTypes().map((d) => d.order)
  assert.deepEqual(orders, [...orders].sort((a, b) => a - b))
})

test('Has Tag takes things with tags (characters, Items, Abilities, Worlds) and refuses the rest', () => {
  for (const type of ['entity', 'character', 'world', 'item', 'ability', 'buff', 'trait', 'class', 'creature']) {
    assert.notEqual(resolveWire({ type }, { type: 'tagged' }).fit, 'rejected', `${type} should wire into Has Tag`)
  }
  for (const type of ['float', 'string', 'stat', 'faction', 'mapRef']) {
    assert.equal(resolveWire({ type }, { type: 'tagged' }).fit, 'rejected', `${type} should not wire into Has Tag`)
  }
})

const TAG_BOARD = (thing: string, tag: string) => `[meta]
id = tag_check
name = "Tag Check"
category = hazards
description = "Branches on a tag."

[nodes]
root: logic_root "On Trigger"
${thing}
tag: logic_has_tag "Has Tag" in:tag=${tag}
br: logic_branch "Branch"
yes: logic_set_flag "Resisted" in:key=resisted
no: logic_set_flag "Bled" in:key=bled

[edges]
root.exec -> br.exec
tag.has -> br.condition
br.true -> yes.exec
br.false -> no.exec
thing.value -> tag.thing
`

function runTagBoard(thing: string, tag: string, mock: ReturnType<typeof createMockLogicServices>) {
  const parsed = parseLogicRecipe(TAG_BOARD(thing, tag), 'tag_check')
  assert.equal(parsed.errors.length, 0, JSON.stringify(parsed.errors))
  assert.ok(parsed.recipe)
  return evaluateLogicBoard(storyboardToLogicGraphDoc(parsed.recipe.board), {
    worldId: 'w',
    activeMapRef: '',
    triggererId: 'goblin',
    sourceId: '',
    position: [0, 0],
    seed: 1,
    services: mock.services
  })
}

test('Has Tag branches on a character tag (case ignored)', () => {
  const thing = 'thing: logic_entity_ref "Goblin" in:value=goblin'
  const tagged = createMockLogicServices({ entities: { goblin: { tags: ['Anti_Bleed'] } } })
  assert.equal(runTagBoard(thing, 'anti_bleed', tagged).issues.length, 0)
  assert.equal(tagged.flags.resisted, true)
  assert.equal(tagged.flags.bled, undefined)

  const plain = createMockLogicServices({ entities: { goblin: { tags: [] } } })
  runTagBoard(thing, 'anti_bleed', plain)
  assert.equal(plain.flags.bled, true)
  assert.equal(plain.flags.resisted, undefined)
})

test('Has Tag runs Yes or No itself, without a Branch', () => {
  const board = (tags: string[]) => {
    const parsed = parseLogicRecipe(`[meta]
id = tag_exec
name = "Tag Exec"
category = hazards
description = "Runs on a tag."

[nodes]
root: logic_root "On Trigger"
thing: logic_entity_ref "Goblin" in:value=goblin
tag: logic_has_tag "Has Tag" in:tag=anti_bleed
yes: logic_set_flag "Resisted" in:key=resisted
no: logic_set_flag "Bled" in:key=bled

[edges]
root.exec -> tag.exec
thing.value -> tag.thing
tag.yes -> yes.exec
tag.no -> no.exec
`, 'tag_exec')
    assert.equal(parsed.errors.length, 0, JSON.stringify(parsed.errors))
    assert.ok(parsed.recipe)
    const mock = createMockLogicServices({ entities: { goblin: { tags } } })
    const res = evaluateLogicBoard(storyboardToLogicGraphDoc(parsed.recipe.board), { worldId: 'w', activeMapRef: '', triggererId: 'goblin', sourceId: '', position: [0, 0], seed: 1, services: mock.services })
    assert.equal(res.issues.length, 0, JSON.stringify(res.issues))
    return mock.flags
  }
  assert.deepEqual([board(['anti_bleed']).resisted, board(['anti_bleed']).bled], [true, undefined])
  assert.deepEqual([board([]).resisted, board([]).bled], [undefined, true])
})

test('Has Tag reads an Item definition’s tags', () => {
  const mock = createMockLogicServices({ tags: { 'item:silver_dagger': ['silver'] } })
  runTagBoard('thing: logic_item_ref "Dagger" in:value=silver_dagger', 'silver', mock)
  assert.equal(mock.flags.resisted, true)
})
