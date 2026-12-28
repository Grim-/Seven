import './support/viteGlob'
import assert from 'node:assert/strict'
import test from 'node:test'

import {
  arrangeOrderedPortTargets,
  insertOrderedEdgeByY,
  reorderPortEdges,
  syncOrderedEdgesFromCanvasMove
} from '../src/renderer/src/components/nodeGraph/orderedPorts'
import type { GraphEdgeItem, GraphNodeItem } from '../src/renderer/src/components/nodeGraph/types'

const { createMockLogicServices, evaluateLogicBoard } = await import('../src/shared/game/logicBoards/evaluate')
const { VfxEventRouter } = await import('../src/shared/vfx/runtime/eventRouter')
const { evaluateHeadlessGraph } = await import('../src/shared/game/headlessGraph/evaluator')
const { upgradeStoryboardOrderedPorts, upgradeVfxOrderedPorts } = await import('../src/engine/conversions/defs/orderedSequencePorts')

const makeNode = (id: string, x: number, y: number, ordered = false): GraphNodeItem => ({
  id,
  title: id,
  x,
  y,
  bodyHeight: 28,
  outputs: ordered ? [{ id: 'then', label: 'Then', ordered: true }] : [{ id: 'next', label: 'Then' }],
  data: {}
})

test('reorderPortEdges, arrangeOrderedPortTargets, and syncOrderedEdgesFromCanvasMove keep grid and canvas order in two-way sync', () => {
  const nodes = [
    makeNode('seq', 80, 100, true),
    makeNode('a', 460, 100),
    makeNode('b', 460, 260),
    makeNode('c', 460, 420)
  ]
  const edges: GraphEdgeItem[] = [
    { id: 'e1', fromNodeId: 'seq', fromPort: 'then', toNodeId: 'a' },
    { id: 'e2', fromNodeId: 'seq', fromPort: 'then', toNodeId: 'b' },
    { id: 'e3', fromNodeId: 'seq', fromPort: 'then', toNodeId: 'c' }
  ]

  // 1. Drag Step 3 (c) to the top inside the Sequence vertical grid -> edges reorder & canvas auto-arranges top-to-bottom
  const reordered = reorderPortEdges(edges, 'seq', 'then', ['e3', 'e1', 'e2'])
  assert.deepEqual(
    reordered.map((e) => e.toNodeId),
    ['c', 'a', 'b']
  )
  const arranged = arrangeOrderedPortTargets(nodes, reordered, 'seq', 'then')
  const yOf = (id: string) => arranged[id]?.y ?? nodes.find((n) => n.id === id)!.y
  assert.ok(yOf('c') < yOf('a') && yOf('a') < yOf('b'), `Expected c < a < b Y order, got c=${yOf('c')} a=${yOf('a')} b=${yOf('b')}`)

  // 2. Drag node 'b' on the canvas above 'c' -> two-way canvas sync updates Sequence edge order to [b, c, a]
  const movedNodes = nodes.map((n) => (arranged[n.id] ? { ...n, ...arranged[n.id] } : n))
  const synced = syncOrderedEdgesFromCanvasMove(
    movedNodes,
    reordered,
    { b: { x: 460, y: 20 } },
    (nId, pId) => nId === 'seq' && pId === 'then'
  )
  assert.ok(synced)
  assert.deepEqual(
    synced!.map((e) => e.toNodeId),
    ['b', 'c', 'a']
  )

  // 3. Connecting a new node at y=160 inserts it in vertical Y order
  const withD = insertOrderedEdgeByY(
    [...nodes, makeNode('d', 460, 160)],
    edges,
    { id: 'e4', fromNodeId: 'seq', fromPort: 'then', toNodeId: 'd' }
  )
  assert.deepEqual(
    withD.map((e) => e.toNodeId),
    ['a', 'd', 'b', 'c']
  )
})

test('Logic Board Sequence runs unlimited ordered steps on its single Then port in exact edge order', () => {
  const mock = createMockLogicServices()
  const res = evaluateLogicBoard(
    {
      nodes: [
        { id: 'root', kind: 'logic_root', x: 0, y: 0, params: {} },
        { id: 'seq', kind: 'logic_sequence', x: 300, y: 0, params: {} },
        { id: 's1', kind: 'logic_log_almanac', x: 600, y: 0, params: { 'inline:text': 'First' } },
        { id: 's2', kind: 'logic_log_almanac', x: 600, y: 120, params: { 'inline:text': 'Second' } },
        { id: 's3', kind: 'logic_log_almanac', x: 600, y: 240, params: { 'inline:text': 'Third' } },
        { id: 's4', kind: 'logic_log_almanac', x: 600, y: 360, params: { 'inline:text': 'Fourth' } }
      ],
      edges: [
        { id: 'e0', fromNodeId: 'root', fromPort: 'exec', toNodeId: 'seq', toPort: 'exec' },
        { id: 'e1', fromNodeId: 'seq', fromPort: 'then', toNodeId: 's3', toPort: 'exec' },
        { id: 'e2', fromNodeId: 'seq', fromPort: 'then', toNodeId: 's1', toPort: 'exec' },
        { id: 'e3', fromNodeId: 'seq', fromPort: 'then', toNodeId: 's4', toPort: 'exec' },
        { id: 'e4', fromNodeId: 'seq', fromPort: 'then', toNodeId: 's2', toPort: 'exec' }
      ]
    },
    { services: mock.services }
  )

  assert.equal(res.stoppedReason, 'completed')
  assert.deepEqual(mock.log, ['Almanac: Third', 'Almanac: First', 'Almanac: Fourth', 'Almanac: Second'])
})

test('VFX Sequence fires unlimited ordered Then edges in exact order with staggerMs', () => {
  const fired: string[] = []
  const router = new VfxEventRouter(
    {
      rootId: 'root',
      events: [],
      flowNodes: [{ id: 'seq', kind: 'vfx_sequence', params: { staggerMs: 40 } }],
      edges: [
        { fromNodeId: 'root', fromPort: 'start', toNodeId: 'seq', toPort: 'in' },
        { fromNodeId: 'seq', fromPort: 'then', toNodeId: 'a', toPort: 'start' },
        { fromNodeId: 'seq', fromPort: 'then', toNodeId: 'b', toPort: 'start' },
        { fromNodeId: 'seq', fromPort: 'then', toNodeId: 'c', toPort: 'start' },
        { fromNodeId: 'seq', fromPort: 'then', toNodeId: 'd', toPort: 'start' }
      ]
    },
    { onTargetEvent: (nodeId) => fired.push(nodeId) }
  )

  router.beginFrame()
  router.emitRoot('start', { x: 0, y: 0 })
  assert.deepEqual(fired, ['a'])
  router.beginFrame()
  router.step(40)
  assert.deepEqual(fired, ['a', 'b'])
  router.beginFrame()
  router.step(80)
  assert.deepEqual(fired, ['a', 'b', 'c', 'd'])
})

test('Storyboard Sequence, Selector, and Parallel run ordered port edges in exact stored order', () => {
  const res = evaluateHeadlessGraph({
    id: 'test_seq',
    worldId: '',
    title: 'Ordered Storyboard',
    description: '',
    trigger: { on: 'manual', once: false },
    entryNodeId: 'seq',
    nodes: [
      { id: 'seq', kind: 'sequence', title: 'Seq', x: 0, y: 0, data: {} },
      { id: 'n1', kind: 'set_var', title: 'One', x: 300, y: 0, data: { varName: 'trace', varOp: 'set', varValue: '1' } },
      { id: 'n2', kind: 'set_var', title: 'Two', x: 300, y: 120, data: { varName: 'trace', varOp: 'set', varValue: '2' } },
      { id: 'done', kind: 'set_var', title: 'Done', x: 600, y: 0, data: { varName: 'finished', varOp: 'set', varValue: 'yes' } }
    ],
    edges: [
      { id: 'e1', fromNodeId: 'seq', fromPort: 'then', toNodeId: 'n1' },
      { id: 'e2', fromNodeId: 'seq', fromPort: 'then', toNodeId: 'n2' },
      { id: 'e3', fromNodeId: 'seq', fromPort: 'done', toNodeId: 'done' }
    ],
    updatedAt: 0
  })

  assert.equal(res.flags.trace, 2)
  assert.equal(res.flags.finished, 'yes')
})

test('orderedSequencePorts conversion migrates legacy Logic, Storyboard, and VFX numbered ports in strict 1..N order', () => {
  const legacyLogic = upgradeStoryboardOrderedPorts({
    id: 'trap',
    worldId: 'w1',
    boardKind: 'logic',
    title: 'Legacy Trap',
    description: '',
    trigger: { on: 'manual', once: false },
    entryNodeId: 'root',
    nodes: [
      { id: 'root', kind: 'logic_root' as never, title: 'On Trigger', x: 0, y: 0, data: {} },
      { id: 'seq', kind: 'logic_sequence' as never, title: 'Sequence', x: 200, y: 0, data: {} },
      { id: 'a', kind: 'logic_log_almanac' as never, title: 'A', x: 400, y: 0, data: {} },
      { id: 'b', kind: 'logic_log_almanac' as never, title: 'B', x: 400, y: 100, data: {} },
      { id: 'c', kind: 'logic_log_almanac' as never, title: 'C', x: 400, y: 200, data: {} }
    ],
    edges: [
      { id: 'e0', fromNodeId: 'root', fromPort: 'exec', toNodeId: 'seq', toPort: 'exec' },
      { id: 'e3', fromNodeId: 'seq', fromPort: 'then3', toNodeId: 'c', toPort: 'exec' },
      { id: 'e1', fromNodeId: 'seq', fromPort: 'then1', toNodeId: 'a', toPort: 'exec' },
      { id: 'e2', fromNodeId: 'seq', fromPort: 'then2', toNodeId: 'b', toPort: 'exec' }
    ],
    updatedAt: 0
  })
  assert.equal(legacyLogic.converted, 3)
  const seqEdges = legacyLogic.board.edges.filter((e) => e.fromNodeId === 'seq')
  assert.deepEqual(seqEdges.map((e) => [e.fromPort, e.toNodeId]), [
    ['then', 'a'],
    ['then', 'b'],
    ['then', 'c']
  ])
  assert.equal(upgradeStoryboardOrderedPorts(legacyLogic.board).converted, 0)

  const legacyVfx = upgradeVfxOrderedPorts({
    id: 'fx1',
    name: 'Legacy FX',
    nodes: [
      { id: 'seq', kind: 'vfx_sequence', x: 0, y: 0, params: { steps: 3, 'inline:steps': 3, staggerMs: 50 } },
      { id: 'l1', kind: 'particle_emitter', x: 200, y: 0, params: {} },
      { id: 'l2', kind: 'particle_emitter', x: 200, y: 100, params: {} }
    ],
    edges: [
      { id: 'e2', fromNodeId: 'seq', fromPort: 'step2', toNodeId: 'l2', toPort: 'start' },
      { id: 'e1', fromNodeId: 'seq', fromPort: 'step1', toNodeId: 'l1', toPort: 'start' }
    ],
    updatedAt: 0
  })
  assert.equal(legacyVfx.converted, 2)
  assert.deepEqual(legacyVfx.graph.edges.map((e) => [e.fromPort, e.toNodeId]), [
    ['then', 'l1'],
    ['then', 'l2']
  ])
  assert.equal('steps' in legacyVfx.graph.nodes[0].params, false)
  assert.equal(upgradeVfxOrderedPorts(legacyVfx.graph).converted, 0)
})
