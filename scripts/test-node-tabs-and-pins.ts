import './support/viteGlob'
import assert from 'node:assert/strict'
import test from 'node:test'

import { settingTabs, tabsThatFit } from '../src/renderer/src/components/nodeGraph/settingTabs'
import { foldRowPoint, inputPortPoint, inputRows, measureNodeHeight, NODE_HEADER_HEIGHT, NODE_PORT_ROW_HEIGHT, outputEdgePoint, outputRows } from '../src/renderer/src/components/nodeGraph/layout'
import type { GraphEdgeItem, GraphNodeItem } from '../src/renderer/src/components/nodeGraph/types'

test('settingTabs keeps compact single-section nodes flat and tabs multi-section or >5-setting nodes with Common first', () => {
  const small = [
    { section: 'Settings' },
    { section: 'Settings' },
    { section: 'Settings' }
  ]
  assert.deepEqual(settingTabs(small), [])

  const multi = [
    { section: 'Look', common: true },
    { section: 'Emission', common: true },
    { section: 'Look' },
    { section: 'Motion' },
    { section: 'Forces' }
  ]
  const tabs = settingTabs(multi)
  assert.deepEqual(
    tabs.map((t) => t.label),
    ['Common', 'Look', 'Motion', 'Forces']
  )
  assert.equal(tabs[0].inputs.length, 2)
})

test('settingTabs merges overflow sections beyond 5 tabs into More with section headings', () => {
  const many = [
    { section: 'A', common: true },
    { section: 'S1' },
    { section: 'S1' },
    { section: 'S2' },
    { section: 'S2' },
    { section: 'S3' },
    { section: 'S4' },
    { section: 'S5' },
    { section: 'S6' }
  ]
  const tabs = settingTabs(many)
  assert.equal(tabs.length, 5)
  assert.equal(tabs[0].label, 'Common')
  assert.equal(tabs[4].label, 'More')
  assert.equal(tabs[4].headed, true)
})

test('tabs have a line to themselves below every output row, and sockets, wires and height follow', () => {
  const node: GraphNodeItem = {
    id: 'n1',
    title: 'Particle System',
    x: 0,
    y: 0,
    bodyHeight: 28,
    foldLabel: 'Settings (9)',
    foldAt: 2,
    foldOpen: true,
    foldTabs: [
      { id: 'Common', label: 'Common' },
      { id: 'Look', label: 'Look' }
    ],
    foldTab: 'Look',
    inputs: [{ id: 'start', label: 'Start' }, { id: 'stop', label: 'Stop' }, { id: 'color', label: 'Color' }],
    outputs: [
      { id: 'onStart', label: 'On Start', ordered: true },
      { id: 'onEnd', label: 'On End' },
      { id: 'onDeath', label: 'On Particle Death' }
    ],
    data: {}
  }
  const rowY = (row: number) => NODE_HEADER_HEIGHT + 28 + 5 + row * NODE_PORT_ROW_HEIGHT + Math.round(NODE_PORT_ROW_HEIGHT / 2)
  const at = { x: 0, y: 0 }
  assert.deepEqual(inputRows(node).map((r) => r.kind), ['port', 'port', 'blank', 'fold', 'port'])
  assert.equal(foldRowPoint(node).y, rowY(3))
  assert.equal(inputPortPoint(node, at, 'color').y, rowY(4))

  // Step rows under an ordered output push the tabs further down.
  const edges: GraphEdgeItem[] = ['a', 'b'].map((to) => ({ id: to, fromNodeId: 'n1', fromPort: 'onStart', toNodeId: to }))
  assert.equal(foldRowPoint(node, at, edges).y, rowY(5))
  assert.equal(inputPortPoint(node, at, 'color', edges).y, rowY(6))
  assert.equal(measureNodeHeight(node, edges) - measureNodeHeight(node), 2 * NODE_PORT_ROW_HEIGHT)

  // A plain fold row, without tabs, stays beside the outputs.
  assert.deepEqual(inputRows({ ...node, foldTabs: undefined }).map((r) => r.kind), ['port', 'port', 'fold', 'port'])
})

test('tabs that do not fit their line go under the +N button, never the active one', () => {
  const widths = [40, 40, 40, 40, 40]
  assert.deepEqual(tabsThatFit(widths, 232, 8, 20, 0), [0, 1, 2, 3, 4], 'exactly fitting, no button is needed')
  assert.deepEqual(tabsThatFit(widths, 231, 8, 20, 0), [0, 1, 2, 3])
  assert.deepEqual(tabsThatFit(widths, 120, 8, 20, 0), [0, 1])
  assert.deepEqual(tabsThatFit(widths, 120, 8, 20, 4), [0, 4], 'the active tab shows in place of the last')
  assert.deepEqual(tabsThatFit(widths, 120, 8, 20, -1), [0, 1])
  assert.deepEqual(tabsThatFit(widths, 10, 8, 20, 3), [3])
  assert.deepEqual(tabsThatFit([], 10, 8, 20, -1), [])
})

test('layout accounts for pinned wired inputs above tabs, non-wireable param rows, and ordered step rows', () => {
  const node: GraphNodeItem = {
    id: 'n1',
    title: 'Test Node',
    x: 100,
    y: 200,
    bodyHeight: 28,
    foldLabel: 'Settings (2)',
    foldAt: 2,
    foldOpen: true,
    foldTabs: [
      { id: 'Common', label: 'Common' },
      { id: 'Forces', label: 'Forces' }
    ],
    foldTab: 'Common',
    inputs: [
      { id: 'exec', label: 'Run', flow: 'event', shape: 'flow' },
      { id: 'wind', label: 'Wind' }, // pinned wired setting above foldAt=2
      { id: 'param:mode', label: 'Play Mode', wireable: false },
      { id: 'rate', label: 'Rate / s' }
    ],
    outputs: [
      { id: 'then', label: 'Then', flow: 'event', shape: 'flow', ordered: true },
      { id: 'done', label: 'After All', flow: 'event', shape: 'flow' }
    ],
    data: {}
  }
  const edges: GraphEdgeItem[] = [
    { id: 'e1', fromNodeId: 'n1', fromPort: 'then', toNodeId: 'a' },
    { id: 'e2', fromNodeId: 'n1', fromPort: 'then', toNodeId: 'b' }
  ]

  const inRows = inputRows(node)
  assert.equal(inRows[0].kind, 'port')
  assert.equal(inRows[1].kind, 'port')
  assert.equal(inRows[2].kind, 'fold')
  assert.equal(inRows[3].kind, 'port')
  assert.equal(inRows[4].kind, 'port')

  // Socket Y for 'rate' sits at row index 4 (after fold row and non-wireable param row)
  const ratePt = inputPortPoint(node, { x: 0, y: 0 }, 'rate')
  assert.equal(ratePt.y, 200 + NODE_HEADER_HEIGHT + 28 + 5 + 4 * NODE_PORT_ROW_HEIGHT + Math.round(NODE_PORT_ROW_HEIGHT / 2))

  // Output rows place step 1 at row 1, step 2 at row 2, and 'done' at row 3
  const outRows = outputRows(node, edges)
  assert.deepEqual(
    outRows.map((r) => r.kind),
    ['port', 'step', 'step', 'port']
  )
  const e1Pt = outputEdgePoint(node, edges[0], edges)
  const e2Pt = outputEdgePoint(node, edges[1], edges)
  assert.equal(e2Pt.y - e1Pt.y, NODE_PORT_ROW_HEIGHT)
  assert.ok(measureNodeHeight(node, edges) > NODE_HEADER_HEIGHT + 28 + 4 * NODE_PORT_ROW_HEIGHT)
})
