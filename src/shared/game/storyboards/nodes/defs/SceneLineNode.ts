import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import { CAST_EXPORTS, LINES_EXPORTS, SHEET_EXPORTS, STAGE_EXPORTS, type ExportFields } from '../../exports'
import { interactivePropPorts } from '../../stageElements'
import type { ExposableFieldSpec, StoryNodeData } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class SceneLineNode extends StoryNodeDef {
  readonly id = 'scene_line'
  readonly label = 'Visual Novel Scene'
  readonly group = 'Story & Stage'
  readonly subgroup = 'Scenes & Prose'
  readonly stage = true
  readonly badge = 'VN'
  readonly description = 'Backdrop + standees + multi-line character dialogue script inside one node.'
  readonly tone = 'accent'
  readonly icon = 'MessageCircle'
  readonly order = 3002
  readonly defaultData = { speakerName: '', standeeSide: 'left', text: '', lines: [{ id: 'l1', speakerName: '', standeeSide: 'left', text: '' }] }
  readonly exports: ExportFields = { ...STAGE_EXPORTS, speakerSheet: SHEET_EXPORTS, cast: CAST_EXPORTS, lines: LINES_EXPORTS }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'speakerSheet', label: 'Speaker', kind: 'actor' },
    { key: 'speakerName', label: 'Speaker Display Name', kind: 'text' },
    { key: 'speakerImage', label: 'Speaker Portrait', kind: 'art' },
    { key: 'image', label: 'Scene Backdrop', kind: 'art' },
    { key: 'frameImage', label: 'Frame Art', kind: 'art' },
    { key: 'text', label: 'Opening Line', kind: 'textarea' }
  ]

  /** Next, Custom Response when DM improv is on, then the branching stage props. */
  getOutputs(data: StoryNodeData): BoardPortSpec[] {
    const out: BoardPortSpec[] = [{ id: 'next', label: 'Next', tone: 'default' }]
    if (data.allowDmImprov) out.push({ id: 'improv', label: 'Custom Response', tone: 'accent' })
    return [...out, ...interactivePropPorts(data.props, data.lines?.map((l) => l.props))]
  }
}

registerBoardNode(new SceneLineNode(), BUILTIN_BOARD_NODE_OWNER)
