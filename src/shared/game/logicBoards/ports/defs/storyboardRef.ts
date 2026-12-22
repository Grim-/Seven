import { registerRefType } from '../refType'

registerRefType({
  id: 'storyboardRef',
  label: 'Storyboard',
  tone: 'ok',
  order: 97,
  valueNode: { id: 'logic_storyboard_ref', subgroup: 'boards', icon: 'Film' }
})
