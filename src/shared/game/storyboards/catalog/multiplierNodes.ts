import { registerGraphNode } from '../../../extensions/nodes/registry'

registerGraphNode(
  {
    id: 'utility_router',
    graphScope: 'storyboard',
    label: 'Utility Scorer',
    group: 'Flow & Logic',
    subgroup: 'Branching & Routing',
    description:
      'Scores branches against live context (flags, vars, recency penalty) and routes to the highest-scoring or softmax-weighted branch.',
    tone: 'cyan',
    outputs: [
      { id: 'branch_a', label: 'Branch A', tone: 'cyan' },
      { id: 'branch_b', label: 'Branch B', tone: 'cyan' },
      { id: 'branch_c', label: 'Branch C', tone: 'cyan' },
      { id: 'fallback', label: 'Fallback', tone: 'default' }
    ],
    getOutputs(data) {
      const count = Math.max(2, Math.min(4, Math.round(Number(data.branchCount ?? 3))))
      const keys = ['a', 'b', 'c', 'd'].slice(0, count)
      return [
        ...keys.map((k) => ({
          id: `branch_${k}`,
          label: String(data[`label_${k}`] || `Branch ${k.toUpperCase()}`),
          tone: 'cyan' as const
        })),
        { id: 'fallback', label: 'Fallback', tone: 'default' as const }
      ]
    },
    defaultData: {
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
    },
    params: [
      {
        kind: 'number',
        id: 'branchCount',
        label: 'Branches',
        min: 2,
        max: 4,
        step: 1,
        default: 3,
        group: 'Scoring'
      },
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
      {
        kind: 'text',
        id: 'scoreVar',
        label: 'Store Winner In Var',
        placeholder: 'e.g. chosen_intent',
        default: '',
        group: 'Scoring'
      },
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
    ],
    getSubtitle(data) {
      const n = Math.max(2, Math.min(4, Math.round(Number(data.branchCount ?? 3))))
      return `${n} scored · ${data.pickMode === 'softmax' ? 'softmax' : 'top-1'}`
    }
  },
  'builtin'
)

registerGraphNode(
  {
    id: 'clock_tick',
    graphScope: 'storyboard',
    label: 'Progress Clock',
    group: 'Flow & Logic',
    subgroup: 'Clocks & Tension',
    description:
      'Advances or reduces a named multi-segment Progress Clock (e.g. Alert 4/6, Ritual 3/8) and routes to Ticked, Filled, or Emptied.',
    tone: 'alert',
    outputs: [
      { id: 'ticked', label: 'Ticked', tone: 'ok' },
      { id: 'filled', label: 'Filled', tone: 'alert' },
      { id: 'emptied', label: 'Emptied', tone: 'cyan' }
    ],
    defaultData: {
      clockName: 'alert',
      segments: 6,
      delta: 1,
      resetOnFill: false,
      recordChronicle: true
    },
    params: [
      {
        kind: 'text',
        id: 'clockName',
        label: 'Clock Name',
        placeholder: 'e.g. city_alert',
        default: 'alert',
        group: 'Clock'
      },
      {
        kind: 'number',
        id: 'segments',
        label: 'Segments',
        min: 2,
        max: 12,
        step: 1,
        default: 6,
        group: 'Clock'
      },
      {
        kind: 'number',
        id: 'delta',
        label: 'Tick Delta',
        min: -6,
        max: 6,
        step: 1,
        default: 1,
        group: 'Clock'
      },
      {
        kind: 'boolean',
        id: 'resetOnFill',
        label: 'Reset to 0 on Fill',
        default: false,
        group: 'Clock'
      },
      {
        kind: 'boolean',
        id: 'recordChronicle',
        label: 'Record in Chronicle',
        default: true,
        group: 'Clock'
      }
    ],
    getSubtitle(data) {
      const name = String(data.clockName || 'clock')
      const delta = Number(data.delta ?? 1)
      const sign = delta >= 0 ? `+${delta}` : String(delta)
      return `${name} (${sign} / ${data.segments ?? 6})`
    }
  },
  'builtin'
)

registerGraphNode(
  {
    id: 'vfx_cue',
    graphScope: 'storyboard',
    label: 'Play VFX Cue',
    group: 'Story & Stage',
    subgroup: 'Stage & Audio',
    description: 'Triggers a VFX Studio particle/impact prefab live on the Stage, Play View, or Chat canvas.',
    tone: 'accent',
    outputs: [{ id: 'next', label: 'Next', tone: 'default' }],
    defaultData: {
      prefabId: '',
      intensity: 1,
      target: 'center',
      durationMs: 0
    },
    params: [
      {
        kind: 'entity',
        id: 'prefabId',
        label: 'VFX Prefab',
        entityKind: 'vfx',
        default: '',
        group: 'VFX'
      },
      {
        kind: 'number',
        id: 'intensity',
        label: 'Intensity',
        min: 0.2,
        max: 2.5,
        step: 0.1,
        default: 1,
        group: 'VFX'
      },
      {
        kind: 'choice',
        id: 'target',
        label: 'Stage Anchor',
        options: [
          { value: 'center', label: 'Stage Center' },
          { value: 'fullscreen', label: 'Fullscreen' },
          { value: 'speaker', label: 'Active Speaker' }
        ],
        default: 'center',
        group: 'VFX'
      },
      {
        kind: 'number',
        id: 'durationMs',
        label: 'Override Duration',
        min: 0,
        max: 8000,
        step: 100,
        unit: 'ms',
        default: 0,
        group: 'VFX',
        hint: '0 uses the VFX prefab default duration.'
      }
    ],
    getSubtitle(data) {
      return data.prefabId ? `VFX · ${String(data.prefabId)}` : 'Pick VFX prefab'
    }
  },
  'builtin'
)
