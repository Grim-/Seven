import { useMemo } from 'react'
import { engine } from '../../../../../lib/ipc'
import { useLive } from '../../../../../lib/useLive'
import { registerPortEditor, type PortEditorProps } from '../../registry'
import { PortPick, refShown } from '../PortPick'

function LootTablePortEditor({ spec, value, onChange }: PortEditorProps) {
  const tables = useLive(() => engine('lootTables.list'), 'lootTables.changed') ?? []
  const options = useMemo(() => tables.map((t) => ({ value: t.id, label: t.name || t.id, group: 'Loot Tables' })), [tables])
  return <PortPick spec={spec} value={refShown(spec, value)} options={options} onChange={onChange} />
}

registerPortEditor({ id: 'lootTable', component: LootTablePortEditor })
