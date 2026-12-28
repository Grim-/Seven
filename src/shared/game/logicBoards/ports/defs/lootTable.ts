import { registerRefType } from '../refType'

registerRefType({
  id: 'lootTable',
  label: 'Loot Table',
  tone: 'accent',
  family: 'Rules & Items',
  order: 89,
  valueNode: { id: 'logic_loot_table_ref', subgroup: 'gameRules', icon: 'Award' }
})
