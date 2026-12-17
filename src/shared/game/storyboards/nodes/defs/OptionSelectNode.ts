import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import { SELECT_OPTIONS_EXPORTS, STAGE_EXPORTS, type ExportFields } from '../../exports'
import type { StoryNodeData } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class OptionSelectNode extends StoryNodeDef {
  readonly id = 'option_select'
  readonly label = 'Pick Gallery'
  readonly group = 'Story & Stage'
  readonly subgroup = 'Player & Cards'
  readonly stage = true
  readonly badge = 'PICK'
  readonly description =
    'Show the player a gallery of illustrated cards to pick one from — hand-made options (image + any @link or text) and/or a list generated from any Kind filtered by tags, like Hero Select — and store the pick in a variable.'
  readonly tone = 'accent'
  readonly icon = 'Boxes'
  readonly order = 3021
  readonly defaultData = {
    pickerHeading: 'Choose one',
    choiceVar: 'selected',
    selectOptions: [
      { id: 'opt_1', label: 'Option 1' },
      { id: 'opt_2', label: 'Option 2' }
    ]
  }
  readonly exports: ExportFields = { ...STAGE_EXPORTS, selectOptions: SELECT_OPTIONS_EXPORTS }

  /** Next, or with `branchPerOption` one port per option (plus one shared wire for entries listed from a Kind). */
  getOutputs(data: StoryNodeData): BoardPortSpec[] {
    const opts = data.selectOptions ?? []
    if (!data.branchPerOption || !opts.length) return [{ id: 'next', label: 'Next', tone: 'default' }]
    const own: BoardPortSpec[] = opts.map((o, idx) => ({
      id: `pick:${o.id}`,
      label: o.label.trim().slice(0, 22) || `Option ${idx + 1}`,
      tone: 'accent'
    }))
    return data.pickKind ? [...own, { id: 'next', label: 'Listed entry', tone: 'default' }] : own
  }

  /** The pick is answered as `pick:<id>` so it is known; it leaves by `next` unless that option has its own wire
   *  (entries listed from a Kind, `pick:@kind:id`, always leave by `next`). */
  routeOutput(data: StoryNodeData, portId: string): string {
    return portId.startsWith('pick:') && (!data.branchPerOption || portId.startsWith('pick:@')) ? 'next' : portId
  }
}

registerBoardNode(new OptionSelectNode(), BUILTIN_BOARD_NODE_OWNER)
