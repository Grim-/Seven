import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import { interactivePropPorts } from '../../stageElements'
import type { ExposableFieldSpec, StoryNodeData } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class MetaEventNode extends StoryNodeDef {
  readonly id = 'meta_event'
  readonly label = 'Meta-Event Confrontation'
  readonly group = 'World & Triggers'
  readonly subgroup = 'Encounters & Shops'
  readonly waitsForScreen = true
  readonly badge = 'EVENT'
  readonly description = 'Launch an interactive Faction / World Meta-Event confrontation.'
  readonly tone = 'alert'
  readonly icon = 'Swords'
  readonly order = 4018
  readonly defaultData = { eventId: '', autoBegin: true }
  readonly exposable: readonly ExposableFieldSpec[] = [{ key: 'eventId', label: 'World Event', kind: 'event' }]

  /** After Scene, then the branching stage props. */
  getOutputs(data: StoryNodeData): BoardPortSpec[] {
    return [{ id: 'next', label: 'After Scene', tone: 'cyan' }, ...interactivePropPorts(data.props, data.lines?.map((l) => l.props))]
  }
}

registerBoardNode(new MetaEventNode(), BUILTIN_BOARD_NODE_OWNER)
