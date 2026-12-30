import { defTypes, onDefTypes } from '../../defs/defs'
import { graphTypeRegistry, registerGraphType } from '../../../graphTypes'
import { refValue } from './refType'

/** The picker widget for a game definition type's port (`gameDef:<def type>`). */
export const gameDefWidget = (defType: string): string => `gameDef:${defType}`

/**
 * Every game definition type that declares a `port` is a Logic Board reference type with its own
 * picker and Value node — a new definition type needs no Logic Board edits. It wires into Has Tag
 * when its definitions have tags (`tagsOf`). Follows the definition types as they register, so
 * loading Logic Boards never forces the whole game system in.
 */
function syncDefPortTypes(): void {
  for (const [index, def] of defTypes().entries()) {
    const port = def.port
    if (!port || graphTypeRegistry.has(port.type)) continue
    registerGraphType(
      {
        id: port.type,
        label: def.label,
        domain: 'ref',
        discrete: true,
        fieldable: false,
        widget: gameDefWidget(def.type),
        tone: 'accent',
        family: 'Rules & Items',
        order: 85 + index / 100,
        names: def.type,
        ...(def.tagsOf ? { tagged: true } : {}),
        valueNode: {
          id: port.node,
          subgroup: port.subgroup,
          icon: def.icon,
          ...(port.default ? { default: refValue(port.type, port.default) } : {})
        },
        inline: (raw) => (typeof raw === 'string' ? refValue(port.type, raw) : null),
        stored: (v) => (v.kind === 'ref' ? v.id : null)
      },
      'builtin'
    )
  }
}

onDefTypes(syncDefPortTypes)
syncDefPortTypes()
