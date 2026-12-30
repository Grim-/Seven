import { domainOf, registerGraphConversion } from '../types'
import { compAt } from '../values'

// Named Character -> Entity (a picked character sheet plugs into any Target port)
registerGraphConversion({
  id: 'character-to-entity',
  order: 59,
  applies: (from, to) => from.type === 'character' && to.type === 'entity',
  resolve: () => ({ result: { type: 'entity' }, step: 'Character as entity' }),
  convert: (value) => ({ kind: 'entity', id: value.kind === 'ref' ? value.id : '' })
})

// Someone, something or a Group -> Targets (each stays what it is; a named character becomes that character)
registerGraphConversion({
  id: 'to-targets',
  order: 58,
  applies: (from, to) => to.type === 'targets' && ['entity', 'entityList', 'character'].includes(from.type),
  resolve: (from) => ({ result: { type: from.type === 'character' ? 'entity' : from.type } }),
  convert: (value) => (value.kind === 'ref' ? { kind: 'entity', id: value.id } : value)
})

// Any reference -> Text (its id, for logs, notices and keys)
registerGraphConversion({
  id: 'ref-to-string',
  order: 64,
  applies: (from, to) => from.type !== 'signal' && domainOf(from.type) === 'ref' && to.type === 'string',
  resolve: () => ({ result: { type: 'string' }, step: 'Reference id as text' }),
  convert: (value) => ({ kind: 'string', value: value.kind === 'ref' ? value.id : '' })
})

// Single Entity -> 1-element Entity List
registerGraphConversion({
  id: 'entity-to-list',
  order: 60,
  applies: (from, to) => from.type === 'entity' && to.type === 'entityList',
  resolve: () => ({ result: { type: 'entityList' }, step: 'Wrap entity as list' }),
  convert: (value) => (value.kind === 'entity' ? { kind: 'entityList', ids: value.id ? [value.id] : [] } : { kind: 'entityList', ids: [] })
})

// Signal <-> String
registerGraphConversion({
  id: 'signal-string',
  order: 62,
  applies: (from, to) =>
    (from.type === 'string' && to.type === 'signal') || (from.type === 'signal' && to.type === 'string'),
  resolve: (_from, to) => ({ result: { type: to.type } }),
  convert: (value, _from, to) => {
    if (to.type === 'signal') {
      return { kind: 'ref', refType: 'signal', id: value.kind === 'string' ? value.value : '' }
    }
    return { kind: 'string', value: value.kind === 'ref' ? value.id : '' }
  }
})

// Scalar (float / int / bool) -> String (for logs, notices, keys)
registerGraphConversion({
  id: 'scalar-to-string',
  order: 63,
  applies: (from, to) => (from.type === 'float' || from.type === 'int' || from.type === 'bool') && to.type === 'string',
  resolve: () => ({ result: { type: 'string' }, step: 'Format as text' }),
  convert: (value) => {
    if (value.kind !== 'number' || value.lanes[0] === undefined) return { kind: 'string', value: '' }
    const n = compAt(value.lanes[0], 0, 1)
    if (value.type === 'bool') return { kind: 'string', value: n > 0 ? 'true' : 'false' }
    return { kind: 'string', value: String(Number(n.toFixed(4))) }
  }
})
