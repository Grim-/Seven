import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { GraphNodeSpec } from '../src/shared/graphTypes'

const g = await import('../src/shared/graphTypes')
await import('../src/shared/game/logicBoards/nodes')
await import('../src/shared/vfx/nodes')
const { logicNodeRegistry } = await import('../src/shared/extensions/logicBoards/nodes')
const { vfxNodeRegistry } = await import('../src/shared/extensions/vfx/nodes')
const { mapNodeRegistry } = await import('../src/shared/mapGen')
const { insertOrderedEdgeByY } = await import('../src/renderer/src/components/nodeGraph/orderedPorts')
const { wireDistance, wirePointAt } = await import('../src/renderer/src/components/nodeGraph/layout')
const { board } = await import('./support/logicBoard')

const of = (type: string) => ({ type })
const best = (kind: string, type: string) => {
  const def = logicNodeRegistry.get(kind)!
  return g.fittingInputs(def, g.nodeParams(def, {}), of(type))[0]?.input.id
}
const ends = (graph: ReturnType<typeof board>) => graph.edges.map((e) => `${e.fromNodeId}.${e.fromPort}>${e.toNodeId}.${e.toPort}`)

test('a new node is wired into the input that suits the wire', () => {
  assert.equal(best('logic_deal_damage', 'entity'), 'target')
  assert.equal(best('logic_deal_damage', 'trigger'), 'exec')
  assert.equal(best('logic_deal_damage', 'float'), 'amount')
  assert.equal(best('logic_deal_damage', 'int'), 'times', 'a whole number goes to the whole-number input, though Amount comes first')
  assert.equal(best('logic_root', 'entity'), undefined)
})

test('an input is found from the graph, and none when nothing fits', () => {
  const graph = board({ root: ['logic_root'], hurt: ['logic_deal_damage'], num: ['logic_float'] }, [])
  assert.equal(g.wireInput(logicNodeRegistry, graph, 'root', 'triggerer', 'hurt', null), 'target')
  assert.equal(g.wireInput(logicNodeRegistry, graph, 'root', 'exec', 'num', null), undefined)
})

test('a Value node bound to a property takes no wire', () => {
  const def = logicNodeRegistry.get('logic_float')!
  const taken = (params: Record<string, unknown>) => g.fittingInputs(def, g.nodeParams(def, params), of('float')).length
  assert.equal(taken({}), 1)
  assert.equal(taken({ [g.PROPERTY_PARAM]: 'p' }), 0)
})

const editors: [string, readonly GraphNodeSpec[]][] = [
  ['Logic Boards', logicNodeRegistry.list()],
  ['Map Generator', mapNodeRegistry.list()],
  ['VFX', vfxNodeRegistry.list()]
]
for (const [name, defs] of editors) {
  test(`${name}: whatever an output gives, the chosen input takes it, and no fitting node is missed`, () => {
    assert.ok(defs.length > 20)
    const types = new Map(defs.flatMap((d) => g.nodeOutputs(d, g.nodeParams(d, {}), { nodes: [], edges: [] }).map((o) => [o.type.type, o.type] as const)))
    for (const type of types.values()) {
      for (const def of defs) {
        const params = g.nodeParams(def, {})
        const takes = g.nodeInputs(def, params).filter((i) => !g.graphTypeRegistry.get(i.type.type)?.unwired && g.resolveWire(type, i.type).fit !== 'rejected')
        const [first] = g.fittingInputs(def, params, type)
        assert.equal(Boolean(first), takes.length > 0, `${type.type} into ${def.id}`)
        const exact = takes.find((i) => i.type.type === type.type)
        if (exact) assert.equal(first.input.id, exact.id, `${type.type} into ${def.id}`)
      }
    }
  })
}

test('a node goes in the middle of a flow wire', () => {
  const graph = board({ root: ['logic_root'], b: ['logic_deal_damage'], mid: ['logic_chance'] }, ['root.exec>b.exec'])
  const made = g.insertOnWire(logicNodeRegistry, graph, 'e0', 'mid', null)
  assert.deepEqual(ends(made!.graph), ['root.exec>mid.exec', 'mid.yes>b.exec'])
  assert.deepEqual(ends(graph), ['root.exec>b.exec'], 'the graph given is left as it was')
})

test('a node goes in the middle of a value wire, whose far end keeps its input', () => {
  const graph = board({ num: ['logic_float'], b: ['logic_deal_damage'], mid: ['logic_clamp'] }, ['num.value>b.amount'])
  const made = g.insertOnWire(logicNodeRegistry, graph, 'e0', 'mid', null)
  assert.equal(made?.graph.edges[0].toNodeId, 'mid')
  assert.equal(made?.graph.edges[1].toPort, 'amount')
})

test('a node that fits only one side, or has wires already, is refused', () => {
  const fits = (kind: string, wires: Parameters<typeof board>[1]) =>
    g.insertOnWire(logicNodeRegistry, board({ root: ['logic_root'], b: ['logic_deal_damage'], c: ['logic_heal'], mid: [kind] }, wires), 'e0', 'mid', null)
  assert.equal(fits('logic_deal_damage', ['root.triggerer>b.target']), null, 'takes a character but gives none')
  assert.equal(fits('logic_root', ['root.exec>b.exec']), null, 'takes nothing')
  assert.equal(fits('logic_chance', ['root.exec>b.exec', 'mid.yes>c.exec']), null, 'already wired')
  assert.ok(fits('logic_chance', ['root.exec>b.exec']))
})

test('a step put in the middle of an ordered port keeps its number', () => {
  const graph = board(
    { seq: ['logic_sequence'], a: ['logic_heal'], b: ['logic_heal'], c: ['logic_heal'], mid: ['logic_chance'] },
    ['seq.then>a.exec', 'seq.then>b.exec', 'seq.then>c.exec']
  )
  const made = g.insertOnWire(logicNodeRegistry, graph, 'e1', 'mid', null)!
  assert.deepEqual(made.graph.edges.filter((e) => e.fromNodeId === 'seq').map((e) => e.toNodeId), ['a', 'mid', 'c'])
})

test('a step added between two others lands in height order', () => {
  const step = (id: string, toNodeId: string) => ({ id, fromNodeId: 'seq', fromPort: 'then', toNodeId })
  const nodes = [{ id: 'a', y: 0 }, { id: 'c', y: 400 }, { id: 'new', y: 200 }]
  assert.deepEqual(insertOrderedEdgeByY(nodes, [step('1', 'a'), step('2', 'c')], step('3', 'new')).map((e) => e.toNodeId), ['a', 'new', 'c'])
})

test('a point on the drawn wire is on it, one beside it is as far as it looks, one beyond reach is not near', () => {
  const [from, to] = [{ x: 0, y: 0 }, { x: 600, y: 300 }]
  for (const t of [0.1, 0.37, 0.5, 0.9]) assert.ok(wireDistance(from, to, wirePointAt(from, to, t), 40) < 1.5)
  assert.ok(Math.abs(wireDistance({ x: 0, y: 0 }, { x: 600, y: 0 }, { x: 300, y: 30 }, 40) - 30) < 0.01)
  assert.equal(wireDistance({ x: 0, y: 0 }, { x: 600, y: 0 }, { x: 300, y: 41 }, 40), Infinity)
})
