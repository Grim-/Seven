import { registerGraphConversion } from '../types'
import { compAt } from '../values'

// Single Entity -> 1-element Entity List
registerGraphConversion({
  id: 'entity-to-list',
  order: 60,
  applies: (from, to) => from.type === 'entity' && to.type === 'entityList',
  resolve: () => ({ result: { type: 'entityList' }, step: 'Wrap entity as list' }),
  convert: (value) => (value.kind === 'entity' ? { kind: 'entityList', ids: value.id ? [value.id] : [] } : { kind: 'entityList', ids: [] })
})

// Number (float / int) -> Damage (physical default)
registerGraphConversion({
  id: 'number-to-damage',
  order: 61,
  applies: (from, to) => (from.type === 'float' || from.type === 'int') && to.type === 'damage',
  resolve: () => ({ result: { type: 'damage' }, step: 'Number to physical damage' }),
  convert: (value) => {
    const amount = value.kind === 'number' && value.lanes[0] !== undefined ? compAt(value.lanes[0], 0, 1) : 0
    return { kind: 'damage', amount, damageType: 'physical' }
  }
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
