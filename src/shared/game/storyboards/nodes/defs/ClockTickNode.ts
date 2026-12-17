import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardNodeSpec, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import { interactivePropPorts } from '../../stageElements'
import type { StoryNodeData } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class ClockTickNode extends StoryNodeDef {
  readonly id = 'clock_tick'
  readonly label = 'Progress Clock'
  readonly group = 'Flow & Logic'
  readonly subgroup = 'Clocks & Tension'
  readonly badge = 'CLOCK TICK'
  readonly description =
    'Advances or reduces a named multi-segment Progress Clock (e.g. Alert 4/6, Ritual 3/8) and routes to Ticked, Filled, or Emptied.'
  readonly tone = 'alert'
  readonly order = 6000
  readonly outputs: readonly BoardPortSpec[] = [
    { id: 'ticked', label: 'Ticked', tone: 'ok' },
    { id: 'filled', label: 'Filled', tone: 'alert' },
    { id: 'emptied', label: 'Emptied', tone: 'cyan' }
  ]
  readonly defaultData = { clockName: 'alert', segments: 6, delta: 1, resetOnFill: false, recordChronicle: true }
  readonly params: BoardNodeSpec['params'] = [
    { kind: 'text', id: 'clockName', label: 'Clock Name', placeholder: 'e.g. city_alert', default: 'alert', group: 'Clock' },
    { kind: 'number', id: 'segments', label: 'Segments', min: 2, max: 12, step: 1, default: 6, group: 'Clock' },
    { kind: 'number', id: 'delta', label: 'Tick Delta', min: -6, max: 6, step: 1, default: 1, group: 'Clock' },
    { kind: 'boolean', id: 'resetOnFill', label: 'Reset to 0 on Fill', default: false, group: 'Clock' },
    { kind: 'boolean', id: 'recordChronicle', label: 'Record in Chronicle', default: true, group: 'Clock' }
  ]

  /** Ticked, Filled and Emptied, then the branching stage props. */
  getOutputs(data: StoryNodeData): BoardPortSpec[] {
    return [...this.outputs, ...interactivePropPorts(data.props, data.lines?.map((l) => l.props))]
  }

  getSubtitle(data: Record<string, unknown>): string | undefined {
    const name = String(data.clockName || 'clock')
    const delta = Number(data.delta ?? 1)
    const sign = delta >= 0 ? `+${delta}` : String(delta)
    return `${name} (${sign} / ${data.segments ?? 6})`
  }
}

registerBoardNode(new ClockTickNode(), BUILTIN_BOARD_NODE_OWNER)
