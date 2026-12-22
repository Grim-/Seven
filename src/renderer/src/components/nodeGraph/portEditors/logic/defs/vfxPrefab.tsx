import { useEffect, useMemo } from 'react'
import { ensureVfxPrefabStoreLoaded, useVfxPrefabStore } from '../../../../../store/vfxPrefabs'
import { registerPortEditor, type PortEditorProps } from '../../registry'
import { PortPick, refShown } from '../PortPick'

function VfxPrefabPortEditor({ spec, value, onChange }: PortEditorProps) {
  useEffect(ensureVfxPrefabStoreLoaded, [])
  const prefabs = useVfxPrefabStore((s) => s.prefabs)
  const options = useMemo(() => prefabs.map((p) => ({ value: p.id, label: p.name, group: p.category || 'VFX' })), [prefabs])
  return <PortPick spec={spec} value={refShown(spec, value)} options={options} onChange={onChange} />
}

registerPortEditor({ id: 'vfxPrefab', component: VfxPrefabPortEditor })
