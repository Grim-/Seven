import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { ITEM_TEMPLATES } from '../../../templateKinds'
import { SHEET_EXPORTS, type ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { ConditionNodeDef } from '../kinds/ConditionNodeDef'

export class HasComponentNode extends ConditionNodeDef {
  readonly id = 'has_component'
  readonly label = 'Has ECS / Item'
  readonly subgroup = 'World & Actor'
  readonly badge = 'ECS?'
  readonly description = 'Pure ECS check: does the hero carry a specific Component type or Item ID?'
  readonly icon = 'Boxes'
  readonly order = 2503
  readonly defaultData = { requireComponent: '', itemId: '' }
  readonly exports: ExportFields = { itemId: ITEM_TEMPLATES, actorRef: SHEET_EXPORTS }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'requireComponent', label: 'ECS Component', kind: 'component' },
    { key: 'itemId', label: 'Catalog Item', kind: 'item' }
  ]
}

registerBoardNode(new HasComponentNode(), BUILTIN_BOARD_NODE_OWNER)
