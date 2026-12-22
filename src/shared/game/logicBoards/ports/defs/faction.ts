import { registerRefType } from '../refType'

registerRefType({
  id: 'faction',
  label: 'Faction',
  tone: 'ok',
  order: 96,
  valueNode: { id: 'logic_faction_ref', subgroup: 'world', icon: 'Crown' }
})
