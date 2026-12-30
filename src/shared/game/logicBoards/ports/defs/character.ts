import { registerRefType } from '../refType'

registerRefType({
  id: 'character',
  label: 'Character Sheet',
  tone: 'orange',
  family: 'Characters & Objects',
  order: 89.7,
  names: 'sheet',
  tagged: true,
  valueNode: { id: 'logic_character_ref', label: 'Character Sheet', subgroup: 'characters', icon: 'UserRound' }
})
