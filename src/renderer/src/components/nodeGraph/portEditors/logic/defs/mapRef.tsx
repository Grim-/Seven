import { useLive } from '../../../../../lib/useLive'
import type { BrowseOption } from '../../../../ui'
import { loadMapRefOptions } from '../../../../maps/generator/mapRefOptions'
import { registerPortEditor, type PortEditorProps } from '../../registry'
import { PortPick, refShown } from '../PortPick'

/** The map the board runs on, then every map a reference can name. */
async function loadPortOptions(): Promise<BrowseOption[]> {
  return [{ value: '@active', label: 'Active Map (Current)', group: 'Runtime' }, ...(await loadMapRefOptions())]
}

function MapRefPortEditor({ spec, value, onChange }: PortEditorProps) {
  const options = useLive(loadPortOptions, ['maps.changed', 'worlds.changed']) ?? []
  return <PortPick spec={spec} value={refShown(spec, value)} options={options} onChange={onChange} />
}

registerPortEditor({ id: 'mapRef', component: MapRefPortEditor })
