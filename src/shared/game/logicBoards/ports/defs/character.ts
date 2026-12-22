import { registerRefType } from '../refType'

registerRefType({
  id: 'character',
  label: 'Character',
  tone: 'accent',
  order: 89.7,
  tagged: true,
  valueNode: { id: 'logic_character_ref', subgroup: 'characters', icon: 'UserRound' }
})
