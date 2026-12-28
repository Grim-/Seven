import { refValue, registerRefType } from '../refType'

registerRefType({
  id: 'stance',
  label: 'Stance',
  tone: 'amber',
  family: 'World & Maps',
  order: 96.5,
  valueNode: { id: 'logic_stance', subgroup: 'world', icon: 'Handshake', default: refValue('stance', 'neutral') }
})
