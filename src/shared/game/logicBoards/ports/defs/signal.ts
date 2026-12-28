import { refValue, registerRefType } from '../refType'

registerRefType({
  id: 'signal',
  label: 'Signal',
  tone: 'default',
  family: 'Text & Choices',
  order: 81,
  widget: 'text',
  valueNode: { id: 'logic_signal_ref', subgroup: 'boards', icon: 'Radio', default: refValue('signal', '') }
})
