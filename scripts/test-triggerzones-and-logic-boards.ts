import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Storyboard } from '../src/shared/game/storyboards/types'
import './support/viteGlob'

// Loaded after the glob hook: Logic Board nodes and ports load their folders.
await import('../src/shared/game/rules/conditions')
const { BOARD_KINDS, boardKindOf } = await import('../src/shared/boards/boardIdentity')
const { dmCallableLogicBoards, dryRunLogicBoard, findBoardBrokenRefs, validateBoardInputs } = await import('../src/shared/boards/logicDryRun')
const { cleanTrigger, describeTriggerSummary, firstBlockingCondition, newTrigger, triggerFlagsIn } = await import('../src/shared/game/triggers/trigger')

const BOX = { kind: 'box' as const, x: 100, y: 100, w: 64, h: 64 }

describe('TriggerZone spatial-glue model & conditions', () => {
  it('round-trips cleanTrigger with composable conditions and multi-target object/board/signal links', () => {
    const raw = newTrigger(BOX, {
      name: 'Tavern Gate',
      fires: 'exit',
      once: true,
      conditions: [
        { type: 'storyFlag', key: 'gate_unlocked' },
        { type: 'not', condition: { type: 'storyFlag', key: 'alarm_active' } }
      ],
      targets: [
        { id: 't1', kind: 'object', targetKey: 'prop:door_1' },
        { id: 't2', kind: 'board', boardId: 'ambush_logic', boardKind: 'logic', propertyOverrides: { dc: 14 } },
        { id: 't3', kind: 'signal', signal: 'gate_opened' }
      ]
    })

    const cleaned = cleanTrigger(raw, BOX)
    assert.ok(cleaned)
    assert.equal(cleaned.fires, 'exit')
    assert.equal(cleaned.once, true)
    assert.equal(cleaned.conditions.length, 2)
    assert.equal(cleaned.targets.length, 3)
    assert.deepEqual(triggerFlagsIn(cleaned).sort(), ['alarm_active', 'gate_unlocked'])
    assert.match(describeTriggerSummary(cleaned), /On step out \(2 conditions\)/)
  })

  it('evaluates composable conditions via firstBlockingCondition', () => {
    const conds = [
      { type: 'storyFlag', key: 'has_key' },
      { type: 'not', condition: { type: 'storyFlag', key: 'cursed' } }
    ]
    const blocked1 = firstBlockingCondition(conds, { flags: { has_key: false, cursed: false } } as never)
    assert.equal(blocked1?.key, 'has_key')

    const blocked2 = firstBlockingCondition(conds, { flags: { has_key: true, cursed: true } } as never)
    assert.equal(blocked2?.type, 'not')

    const ok = firstBlockingCondition(conds, { flags: { has_key: true, cursed: false } } as never)
    assert.equal(ok, undefined)
  })
})

describe('Board identity, Logic Boards, Dry-Run Test Bench & DM Invoke Bridge', () => {
  const sampleLogic: Storyboard = {
    id: 'alarm_logic',
    worldId: 'w1',
    boardKind: 'logic',
    dmCallable: true,
    title: 'City Alarm',
    description: 'Raises the city alarm when triggered.',
    inputs: [
      { key: 'severity', label: 'Severity', kind: 'number', defaultValue: '1' },
      { key: 'silent', label: 'Silent', kind: 'boolean', defaultValue: 'false' }
    ],
    trigger: { on: 'manual', signals: ['alarm_raised'], once: false },
    entryNodeId: 'b1',
    nodes: [
      { id: 'b1', kind: 'branch', title: 'Check Gate', x: 0, y: 0, data: { flag: 'gate_open' } },
      { id: 'm1', kind: 'world_mutation', title: 'Sound Bells', x: 200, y: 0, data: { setFlags: { bells_ringing: true } } as never },
      { id: 's1', kind: 'sub_storyboard', title: 'Call Missing', x: 400, y: 0, data: { storyboardId: 'deleted_board' } }
    ],
    edges: [
      { id: 'e1', fromNodeId: 'b1', fromPort: 'then', toNodeId: 'm1' },
      { id: 'e2', fromNodeId: 'm1', fromPort: 'next', toNodeId: 's1' }
    ],
    updatedAt: 1
  }

  it('defaults omitted boardKind to storyboard and respects explicit logic boardKind', () => {
    assert.equal(BOARD_KINDS.storyboard.tone, 'accent')
    assert.equal(BOARD_KINDS.logic.tone, 'blue')
    assert.equal(BOARD_KINDS.vfx.tone, 'purple')
    assert.equal(boardKindOf({}), 'storyboard')
    assert.equal(boardKindOf({ boardKind: 'logic' }), 'logic')
    assert.equal(boardKindOf(sampleLogic), 'logic')
  })

  it('runs dryRunLogicBoard cleanly with mock flags and detects broken references', () => {
    const passRun = dryRunLogicBoard(sampleLogic, { flags: { gate_open: true } })
    assert.equal(passRun.stoppedReason, 'completed')
    assert.deepEqual(passRun.visitedNodes, ['b1', 'm1', 's1'])
    assert.equal(passRun.finalFlags.bells_ringing, true)

    const failRun = dryRunLogicBoard(sampleLogic, { flags: { gate_open: false } })
    assert.equal(failRun.steps[0].status, 'fail')

    const broken = findBoardBrokenRefs(sampleLogic, new Set(['alarm_logic']))
    assert.equal(broken.length, 1)
    assert.equal(broken[0].refId, 'deleted_board')
  })

  it('guards against cycles in dryRunLogicBoard', () => {
    const cyclic: Storyboard = {
      ...sampleLogic,
      nodes: [
        { id: 'a', kind: 'world_mutation', title: 'A', x: 0, y: 0, data: {} },
        { id: 'b', kind: 'world_mutation', title: 'B', x: 100, y: 0, data: {} }
      ],
      edges: [
        { id: 'e1', fromNodeId: 'a', fromPort: 'next', toNodeId: 'b' },
        { id: 'e2', fromNodeId: 'b', fromPort: 'next', toNodeId: 'a' }
      ],
      entryNodeId: 'a'
    }
    const res = dryRunLogicBoard(cyclic)
    assert.equal(res.stoppedReason, 'cycle-guard')
  })

  it('enforces dmCallable opt-in and validates DM inputs', () => {
    const storyBoard: Storyboard = { ...sampleLogic, id: 'story_1', boardKind: 'storyboard', dmCallable: true }
    assert.deepEqual(
      dmCallableLogicBoards([sampleLogic, storyBoard]).map((b) => b.id),
      ['alarm_logic']
    )

    const valid = validateBoardInputs(sampleLogic, { severity: 3, silent: true })
    assert.equal(valid.ok, true)
    if (valid.ok) assert.deepEqual(valid.inputs, { severity: '3', silent: 'true' })

    const badNum = validateBoardInputs(sampleLogic, { severity: 'not-a-number' })
    assert.equal(badNum.ok, false)

    const notAllowed = validateBoardInputs(storyBoard, { severity: 1 })
    assert.equal(notAllowed.ok, false)
  })
})
