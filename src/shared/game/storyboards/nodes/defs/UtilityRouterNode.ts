import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardNodeSpec, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import { interactivePropPorts } from '../../stageElements'
import type { StoryNodeData } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

/** Branch keys in order; `branchCount` (2–4) of them are live. */
const BRANCH_KEYS = ['a', 'b', 'c', 'd'] as const

function branchCount(data: Record<string, unknown>): number {
  return Math.max(2, Math.min(4, Math.round(Number(data.branchCount ?? 3))))
}

export class UtilityRouterNode extends StoryNodeDef {
  readonly id = 'utility_router'
  readonly label = 'Utility Scorer'
  readonly group = 'Flow & Logic'
  readonly subgroup = 'Branching & Routing'
  readonly badge = 'UTILITY ROUT'
  readonly description =
    'Scores branches against live context (flags, vars, recency penalty) and routes to the highest-scoring or softmax-weighted branch.'
  readonly tone = 'cyan'
  readonly order = 6002
  readonly outputs: readonly BoardPortSpec[] = [
    { id: 'branch_a', label: 'Branch A', tone: 'cyan' },
    { id: 'branch_b', label: 'Branch B', tone: 'cyan' },
    { id: 'branch_c', label: 'Branch C', tone: 'cyan' },
    { id: 'fallback', label: 'Fallback', tone: 'default' }
  ]
  readonly defaultData = {
    branchCount: 3,
    pickMode: 'highest',
    recencyPenalty: 25,
    scoreVar: '',
    label_a: 'Branch A',
    base_a: 30,
    flag_a: '',
    expected_a: '',
    bonus_a: 50,
    label_b: 'Branch B',
    base_b: 30,
    flag_b: '',
    expected_b: '',
    bonus_b: 50,
    label_c: 'Branch C',
    base_c: 20,
    flag_c: '',
    expected_c: '',
    bonus_c: 50,
    label_d: 'Branch D',
    base_d: 10,
    flag_d: '',
    expected_d: '',
    bonus_d: 50
  }
  readonly params: BoardNodeSpec['params'] = [
    { kind: 'number', id: 'branchCount', label: 'Branches', min: 2, max: 4, step: 1, default: 3, group: 'Scoring' },
    {
      kind: 'choice',
      id: 'pickMode',
      label: 'Selection Mode',
      options: [
        { value: 'highest', label: 'Highest Score' },
        { value: 'softmax', label: 'Weighted Softmax' }
      ],
      default: 'highest',
      group: 'Scoring'
    },
    {
      kind: 'number',
      id: 'recencyPenalty',
      label: 'Recency Penalty',
      min: 0,
      max: 100,
      step: 5,
      default: 25,
      group: 'Scoring',
      hint: 'Subtracted from whichever branch was chosen last time so repeated visits vary naturally.'
    },
    { kind: 'text', id: 'scoreVar', label: 'Store Winner In Var', placeholder: 'e.g. chosen_intent', default: '', group: 'Scoring' },
    // Branch A
    { kind: 'text', id: 'label_a', label: 'Label', default: 'Branch A', group: 'Branch A' },
    { kind: 'number', id: 'base_a', label: 'Base Score', min: 0, max: 100, step: 5, default: 30, group: 'Branch A' },
    { kind: 'number', id: 'bonus_a', label: 'Match Bonus', min: -100, max: 100, step: 5, default: 50, group: 'Branch A' },
    { kind: 'text', id: 'flag_a', label: 'Context Flag / Var', placeholder: 'e.g. reputation', default: '', group: 'Branch A' },
    { kind: 'text', id: 'expected_a', label: 'Expected Value (optional)', placeholder: 'blank = truthy', default: '', group: 'Branch A' },
    // Branch B
    { kind: 'text', id: 'label_b', label: 'Label', default: 'Branch B', group: 'Branch B' },
    { kind: 'number', id: 'base_b', label: 'Base Score', min: 0, max: 100, step: 5, default: 30, group: 'Branch B' },
    { kind: 'number', id: 'bonus_b', label: 'Match Bonus', min: -100, max: 100, step: 5, default: 50, group: 'Branch B' },
    { kind: 'text', id: 'flag_b', label: 'Context Flag / Var', placeholder: 'e.g. alert_level', default: '', group: 'Branch B' },
    { kind: 'text', id: 'expected_b', label: 'Expected Value (optional)', placeholder: 'blank = truthy', default: '', group: 'Branch B' },
    // Branch C
    { kind: 'text', id: 'label_c', label: 'Label', default: 'Branch C', group: 'Branch C' },
    { kind: 'number', id: 'base_c', label: 'Base Score', min: 0, max: 100, step: 5, default: 20, group: 'Branch C' },
    { kind: 'number', id: 'bonus_c', label: 'Match Bonus', min: -100, max: 100, step: 5, default: 50, group: 'Branch C' },
    { kind: 'text', id: 'flag_c', label: 'Context Flag / Var', placeholder: 'e.g. weather', default: '', group: 'Branch C' },
    { kind: 'text', id: 'expected_c', label: 'Expected Value (optional)', placeholder: 'blank = truthy', default: '', group: 'Branch C' },
    // Branch D
    { kind: 'text', id: 'label_d', label: 'Label', default: 'Branch D', group: 'Branch D' },
    { kind: 'number', id: 'base_d', label: 'Base Score', min: 0, max: 100, step: 5, default: 10, group: 'Branch D' },
    { kind: 'number', id: 'bonus_d', label: 'Match Bonus', min: -100, max: 100, step: 5, default: 50, group: 'Branch D' },
    { kind: 'text', id: 'flag_d', label: 'Context Flag / Var', placeholder: 'e.g. night', default: '', group: 'Branch D' },
    { kind: 'text', id: 'expected_d', label: 'Expected Value (optional)', placeholder: 'blank = truthy', default: '', group: 'Branch D' }
  ]

  /** One port per live branch (named by its label), Fallback, then the branching stage props. */
  getOutputs(data: StoryNodeData & Record<string, unknown>): BoardPortSpec[] {
    return [
      ...BRANCH_KEYS.slice(0, branchCount(data)).map((k) => ({
        id: `branch_${k}`,
        label: String(data[`label_${k}`] || `Branch ${k.toUpperCase()}`),
        tone: 'cyan' as const
      })),
      { id: 'fallback', label: 'Fallback', tone: 'default' },
      ...interactivePropPorts(data.props, data.lines?.map((l) => l.props))
    ]
  }

  getSubtitle(data: Record<string, unknown>): string | undefined {
    return `${branchCount(data)} scored · ${data.pickMode === 'softmax' ? 'softmax' : 'top-1'}`
  }
}

registerBoardNode(new UtilityRouterNode(), BUILTIN_BOARD_NODE_OWNER)
