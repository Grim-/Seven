import { registerRefType } from '../refType'

registerRefType({
  id: 'vfxPrefab',
  label: 'Visual Effect',
  tone: 'purple',
  family: 'Effects & Boards',
  order: 97.5,
  valueNode: { id: 'logic_vfx_prefab_ref', label: 'Visual Effect', subgroup: 'boards', icon: 'Sparkles' }
})
