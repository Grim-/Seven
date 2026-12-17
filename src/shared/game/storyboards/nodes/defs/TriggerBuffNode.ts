import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { BUFF_TEMPLATES } from '../../../templateKinds'
import { SHEET_EXPORTS, type ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class TriggerBuffNode extends StoryNodeDef {
  readonly id = 'trigger_buff'
  readonly label = 'Modify Buff / Status'
  readonly group = 'Character Actions'
  readonly subgroup = 'Health & Status'
  readonly badge = 'BUFF'
  readonly description = 'Apply, remove, strip stacks, or adjust duration of a catalog Buff on a character.'
  readonly tone = 'accent'
  readonly icon = 'Shield'
  readonly order = 5002
  readonly defaultData = { actorRef: '@player', buffId: '', buffAction: 'apply', buffStacks: 1, buffRounds: 0 }
  readonly exports: ExportFields = { buffId: BUFF_TEMPLATES, actorRef: SHEET_EXPORTS }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'buffId', label: 'Catalog Buff', kind: 'buff' },
    { key: 'actorRef', label: 'Target', kind: 'actor_multi' }
  ]
}

registerBoardNode(new TriggerBuffNode(), BUILTIN_BOARD_NODE_OWNER)
