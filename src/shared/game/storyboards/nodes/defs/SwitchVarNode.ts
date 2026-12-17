import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import type { StoryNodeCategory, StoryNodeData } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class SwitchVarNode extends StoryNodeDef {
  readonly id = 'switch_var'
  readonly label = 'Switch / Router'
  readonly group = 'Flow & Logic'
  readonly subgroup = 'Branching & Routing'
  readonly category: StoryNodeCategory = 'composite'
  readonly badge = 'SWITCH'
  readonly description = 'Route to N named outputs by comparing a variable or flag.'
  readonly tone = 'cyan'
  readonly icon = 'GitBranch'
  readonly order = 2
  readonly defaultData = {
    flag: 'tone',
    cases: [
      { id: 'c1', label: 'Case A', op: 'eq', value: 'a' },
      { id: 'c2', label: 'Case B', op: 'eq', value: 'b' }
    ]
  }

  /** One port per case, then Default. */
  getOutputs(data: StoryNodeData): BoardPortSpec[] {
    return [
      ...(data.cases ?? []).map((c, idx) => ({
        id: `case:${c.id}`,
        label: c.label.trim().slice(0, 20) || `Case ${idx + 1}`,
        tone: 'accent' as const
      })),
      { id: 'default', label: 'Default', tone: 'default' }
    ]
  }

  addOutputLabel(): string | undefined {
    return 'Add case'
  }

  addOutput(data: StoryNodeData): { dataPatch: Record<string, unknown>; newPortId: string } | null {
    const cases = data.cases ?? []
    const id = `c_${Date.now().toString(36)}`
    return {
      dataPatch: { cases: [...cases, { id, label: `Case ${cases.length + 1}`, op: 'eq', value: '' }] },
      newPortId: `case:${id}`
    }
  }

  removeOutput(data: StoryNodeData, portId: string): { dataPatch: Record<string, unknown>; prunedPorts: string[] } | null {
    if (!portId.startsWith('case:')) return null
    const caseId = portId.slice(5)
    return { dataPatch: { cases: (data.cases ?? []).filter((c) => c.id !== caseId) }, prunedPorts: [portId] }
  }

  canRemoveOutput(_data: StoryNodeData, portId: string): boolean {
    return portId.startsWith('case:')
  }
}

registerBoardNode(new SwitchVarNode(), BUILTIN_BOARD_NODE_OWNER)
