import { registerCollisionType } from '../registry'

registerCollisionType({
  id: 'never',
  order: 30,
  label: 'Impassable',
  description: 'Nothing gets past.',
  passage: 'never',
  color: '#e04050',
  blocksSight: false,
  crossWhen: [],
  moveCost: 1,
  onEnter: '',
  onLeave: ''
})
