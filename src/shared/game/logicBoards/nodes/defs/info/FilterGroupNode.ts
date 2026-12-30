import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import type { GraphNodeResult } from '../../../../../graphTypes'
import { normalizeTag } from '../../../../../tags'
import { groupOf, strOf } from '../../read'

class FilterGroupNode extends LogicNodeDef {
  readonly id = 'logic_filter_group'
  readonly label = 'Filter Group'
  readonly groupId = 'info'
  readonly subgroupId = 'groups'
  readonly icon = 'Filter'
  readonly tone = 'accent' as const
  readonly description = 'Splits a Group by Tag: those who carry it, and those who don’t.'
  readonly order = 307
  readonly inputs = [
    dataIn('list', 'Group', 'entityList', { wireOnly: true }),
    dataIn('tag', 'Tag', 'string', { default: { kind: 'string', value: '' }, hint: 'undead' })
  ]
  readonly outputs = [dataOut('with', 'With Tag', 'entityList'), dataOut('without', 'Without Tag', 'entityList')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const ids = groupOf(io.input('list'))
    const tag = normalizeTag(strOf(io.input('tag')))
    const carries = new Set(tag ? ids.filter((id) => io.env.services.tagsOf({ kind: 'entity', id })?.some((t) => normalizeTag(t) === tag)) : [])
    return {
      with: { kind: 'entityList', ids: ids.filter((id) => carries.has(id)) },
      without: { kind: 'entityList', ids: ids.filter((id) => !carries.has(id)) }
    }
  }
}

registerLogicNode(new FilterGroupNode(), 'builtin')
