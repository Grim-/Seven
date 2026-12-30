import { registerRefType } from '../refType'

registerRefType({
  id: 'storyboardRef',
  label: 'Storyboard',
  tone: 'purple',
  family: 'Effects & Boards',
  order: 97,
  names: 'storyboard',
  valueNode: { id: 'logic_storyboard_ref', subgroup: 'boards', icon: 'Film' }
})
