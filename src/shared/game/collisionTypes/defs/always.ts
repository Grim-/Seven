import { registerCollisionType } from '../registry'

registerCollisionType({
  id: 'always',
  order: 10,
  label: 'Passable',
  description: 'Anyone crosses it, whatever is under it.',
  passage: 'passable',
  color: '#3fbf7f',
  blocksSight: false,
  crossWhen: [],
  moveCost: 1,
  onEnter: '',
  onLeave: ''
})
