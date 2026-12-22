import { activeUse, writeMapRef } from '@shared/mapGen/mapRef'
import { engine } from '../../../../../lib/ipc'
import { useLive } from '../../../../../lib/useLive'
import type { BrowseOption } from '../../../../ui'
import { registerPortEditor, type PortEditorProps } from '../../registry'
import { PortPick, refShown } from '../PortPick'

async function loadMapRefOptions(): Promise<BrowseOption[]> {
  const [blueprints, worlds] = await Promise.all([engine('maps.list'), engine('worlds.list')])
  const perWorld = await Promise.all(worlds.map(async (w) => ({ world: w, uses: await engine('worlds.maps', { id: w.id }) })))
  return [
    { value: '@active', label: 'Active Map (Current)', group: 'Runtime' },
    ...blueprints.map((m) => ({ value: writeMapRef({ kind: 'blueprint', map: m.id }), label: m.name, group: 'Blueprints' })),
    ...perWorld.flatMap(({ world, uses }) => [
      {
        value: writeMapRef({ kind: 'active', world: world.id }),
        label: `Active Map (${world.name})`,
        group: world.name,
        note: activeUse(world, uses)?.instance.name
      },
      ...uses.map((u) => ({
        value: writeMapRef({ kind: 'world', world: world.id, map: u.map }),
        label: u.instance.name,
        group: world.name
      }))
    ])
  ]
}

function MapRefPortEditor({ spec, value, onChange }: PortEditorProps) {
  const options = useLive(loadMapRefOptions, 'maps.changed') ?? []
  return <PortPick spec={spec} value={refShown(spec, value)} options={options} onChange={onChange} />
}

registerPortEditor({ id: 'mapRef', component: MapRefPortEditor })
