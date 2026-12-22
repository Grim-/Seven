import { engine } from '../../../../lib/ipc'
import { useLive } from '../../../../lib/useLive'
import type { BrowseOption } from '../../../ui'
import type { PortEditorProps } from '../registry'
import { PortPick, refShown } from './PortPick'

async function loadWorldRecordOptions(type: string): Promise<BrowseOption[]> {
  const worlds = await engine('worlds.list')
  const perWorld = await Promise.all(
    worlds.map(async (w) => ({ world: w, records: await engine('worlds.records', { id: w.id, type, layer: 'template' }) }))
  )
  return perWorld.flatMap(({ world, records }) =>
    Object.entries(records).map(([key, rec]) => ({ value: key, label: String(rec.Name || key), group: world.name }))
  )
}

/** Picks one World record of `type` (Places, Regions), grouped by World. */
export function makeWorldRecordPortEditor(type: string) {
  return function WorldRecordPortEditor({ spec, value, onChange }: PortEditorProps) {
    const options = useLive(() => loadWorldRecordOptions(type), 'worlds.changed') ?? []
    return <PortPick spec={spec} value={refShown(spec, value)} options={options} onChange={onChange} />
  }
}
