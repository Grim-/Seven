import { registerGraphConversion } from '../types'

registerGraphConversion({
  id: 'identity',
  order: 0,
  applies: (from, to) => from.type === to.type,
  resolve: (from) => ({ result: { type: from.type } }),
  convert: (value) => value
})
