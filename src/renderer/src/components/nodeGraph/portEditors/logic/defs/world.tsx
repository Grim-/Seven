import { useMemo } from 'react'
import { engine } from '../../../../../lib/ipc'
import { useLive } from '../../../../../lib/useLive'
import { registerPortEditor, type PortEditorProps } from '../../registry'
import { PortPick, refShown } from '../PortPick'

function WorldPortEditor({ spec, value, onChange }: PortEditorProps) {
  const worlds = useLive(() => engine('worlds.list'), 'worlds.changed') ?? []
  const options = useMemo(() => worlds.map((w) => ({ value: w.id, label: w.name, group: 'Worlds' })), [worlds])
  return <PortPick spec={spec} value={refShown(spec, value)} options={options} onChange={onChange} />
}

registerPortEditor({ id: 'world', component: WorldPortEditor })
