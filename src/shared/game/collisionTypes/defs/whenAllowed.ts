import { registerCollisionType } from '../registry'

registerCollisionType({
  id: 'when_allowed',
  order: 20,
  label: 'Only when allowed',
  description: 'Blocks unless Cross when holds for the one moving.',
  passage: 'conditional',
  color: '#e0a030',
  blocksSight: false,
  crossWhen: [],
  moveCost: 1,
  onEnter: '',
  onLeave: ''
})
