import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Storyboard } from '../src/shared/game/storyboards'

const { boardFlags } = await import('../src/shared/game/logicBoards/boardFlags')
const { dryRunLogicBoard } = await import('../src/shared/boards/logicDryRun')

type Node = readonly [id: string, kind: string, data?: Record<string, unknown>]
type Wire = readonly [from: string, fromPort: string, to: string, toPort: string]

const boardOf = (nodes: readonly Node[], wires: readonly Wire[] = []): Storyboard =>
  ({
    id: 'board',
    title: 'Board',
    boardType: 'logic',
    entryNodeId: 'root',
    trigger: { signals: [] },
    nodes: nodes.map(([id, kind, data]) => ({ id, kind, title: id, position: { x: 0, y: 0 }, data: data ?? {} })),
    edges: wires.map(([fromNodeId, fromPort, toNodeId, toPort], i) => ({ id: `e${i}`, fromNodeId, fromPort, toNodeId, toPort }))
  }) as unknown as Storyboard

test('every flag a board names is found once, in order', () => {
  const board = boardOf([
    ['root', 'logic_root'],
    ['set', 'logic_set_flag', { 'inline:key': 'gate_open' }],
    ['get', 'logic_get_flag', { 'inline:key': 'gate_open' }],
    ['add', 'logic_add_to_flag', { 'inline:key': ' bells_rung ' }],
    ['clear', 'logic_clear_flag', { 'inline:key': 'alarm' }],
    ['once', 'logic_once', { 'inline:key': 'met_smith' }]
  ])
  assert.deepEqual(boardFlags(board), ['alarm', 'bells_rung', 'gate_open', 'met_smith'])
})

test('an empty name, a wired name, a flag of one thing and other text are left out', () => {
  const board = boardOf(
    [
      ['root', 'logic_root'],
      ['lever', 'logic_set_flag', { 'inline:key': 'open' }],
      ['blank', 'logic_once'],
      ['wired', 'logic_get_flag', { 'inline:key': 'left_behind' }],
      ['set', 'logic_set_flag', { 'inline:key': 'mood', 'inline:value': 'grim' }]
    ],
    [
      ['root', 'signal', 'wired', 'key'],
      ['root', 'triggerer', 'lever', 'of']
    ]
  )
  assert.deepEqual(boardFlags(board), ['mood'])
})

test('a test run starts from the flags and triggerer it is given', () => {
  const board = boardOf(
    [['root', 'logic_root'], ['get', 'logic_get_flag', { 'inline:key': 'gate_open' }], ['on', 'logic_heal'], ['off', 'logic_once']],
    [
      ['root', 'exec', 'get', 'exec'],
      ['get', 'on', 'on', 'exec'],
      ['get', 'off', 'off', 'exec'],
      ['root', 'triggerer', 'on', 'target']
    ]
  )
  const run = dryRunLogicBoard(board, { flags: { gate_open: true }, triggererId: 'npc_smith' })
  assert.ok(run.visitedNodes.includes('on') && !run.visitedNodes.includes('off'))
  const target = run.wires?.find((w) => w.edgeId === 'e3')?.value
  assert.equal(target?.kind === 'entity' ? target.id : null, 'npc_smith')
  assert.ok(dryRunLogicBoard(board).visitedNodes.includes('off'))
})
