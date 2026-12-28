import { refValue, registerRefType } from '../refType'

registerRefType({
  id: 'mood',
  label: 'Mood Light',
  tone: 'ok',
  family: 'World & Maps',
  order: 92.5,
  valueNode: { id: 'logic_mood_ref', label: 'Mood Light', subgroup: 'maps', icon: 'Sun', default: refValue('mood', 'frost') }
})
