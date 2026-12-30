import type { PortShape, PortTone } from '../../../extensions/nodes/nodeDef'
import { registerGraphType, type GraphValue, type GraphValueNodeSpec } from '../../../graphTypes'

/** A stored reference value of `refType` (a Faction id, a Map ref…). */
export const refValue = (refType: string, id: string): GraphValue => ({ kind: 'ref', refType, id })

/**
 * Registers a Logic Board port type holding a reference to one stored thing (a Faction, a Map, a
 * Storyboard…), picked with the port editor named by `widget` (its own id unless given).
 */
export function registerRefType(spec: {
  id: string
  label: string
  tone: PortTone
  family?: string
  shape?: PortShape
  order: number
  valueNode?: GraphValueNodeSpec
  widget?: string
  tagged?: boolean
  names?: string
}): void {
  const { id, valueNode, widget, tagged, names, ...rest } = spec
  registerGraphType({
    id,
    ...rest,
    domain: 'ref',
    discrete: true,
    fieldable: false,
    widget: widget ?? id,
    ...(valueNode ? { valueNode } : {}),
    ...(tagged ? { tagged } : {}),
    ...(names ? { names } : {}),
    inline: (raw): GraphValue | null => (typeof raw === 'string' ? refValue(id, raw) : null),
    stored: (value) => (value.kind === 'ref' ? value.id : null)
  })
}
