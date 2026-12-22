import { refValue, registerRefType } from '../refType'

registerRefType({
  id: 'stance',
  label: 'Stance',
  tone: 'ok',
  order: 96.5,
  valueNode: { id: 'logic_stance', subgroup: 'world', icon: 'Handshake', default: refValue('stance', 'neutral') }
})
