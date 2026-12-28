import { registerRefType } from '../refType'

registerRefType({
  id: 'faction',
  label: 'Faction',
  tone: 'amber',
  family: 'World & Maps',
  order: 96,
  valueNode: { id: 'logic_faction_ref', subgroup: 'world', icon: 'Crown' }
})
