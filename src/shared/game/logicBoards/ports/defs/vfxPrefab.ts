import { registerRefType } from '../refType'

registerRefType({
  id: 'vfxPrefab',
  label: 'VFX Prefab',
  tone: 'ok',
  order: 97.5,
  valueNode: { id: 'logic_vfx_prefab_ref', label: 'Effect', subgroup: 'boards', icon: 'Sparkles' }
})
