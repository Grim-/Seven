import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { SHEET_EXPORTS, type ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { ConditionNodeDef } from '../kinds/ConditionNodeDef'

export class ActorStatusCheckNode extends ConditionNodeDef {
  readonly id = 'actor_status_check'
  readonly label = 'Actor Status Check'
  readonly subgroup = 'World & Actor'
  readonly badge = 'NPC?'
  readonly description = 'Check if a World NPC is alive, dead, in party, or present here.'
  readonly icon = 'UserCheck'
  readonly order = 2508
  readonly defaultData = { actorRef: '', actorStatus: 'alive' }
  readonly exports: ExportFields = { actorRef: SHEET_EXPORTS }
  readonly exposable: readonly ExposableFieldSpec[] = [{ key: 'actorRef', label: 'Actor / Target', kind: 'actor' }]
}

registerBoardNode(new ActorStatusCheckNode(), BUILTIN_BOARD_NODE_OWNER)
