import type { MapMeta } from '@shared/maps'
import { MAP_REF_CONTROL } from '@shared/mapGen/controls'
import { activeUse, writeMapRef } from '@shared/mapGen/mapRef'
import { BrowsePick } from '../../ui/BrowsePick'
import { registerParamControl, type ParamControlProps } from '../../canvasEditor/paramControls'
import { engine } from '../../../lib/ipc'
import { useLive } from '../../../lib/useLive'

const fromGraph = (data: { generator?: unknown }) => (data.generator ? undefined : 'Not from a graph')

async function loadOptions() {
  const [blueprints, worlds] = await Promise.all([engine('maps.list'), engine('worlds.list')])
  const full = await Promise.all(blueprints.map((m: MapMeta) => engine('maps.get', { id: m.id })))
  const perWorld = await Promise.all(worlds.map(async (w) => ({ world: w, uses: await engine('worlds.maps', { id: w.id }) })))
  return [
    ...full.flatMap((m) => (m ? [{ value: writeMapRef({ kind: 'blueprint', map: m.id }), label: m.name, group: 'Blueprints', note: fromGraph(m) }] : [])),
    ...perWorld.flatMap(({ world, uses }) => [
      { value: writeMapRef({ kind: 'active', world: world.id }), label: 'Active Map (Play)', group: world.name, note: activeUse(world, uses)?.instance.name },
      ...uses.map((u) => ({ value: writeMapRef({ kind: 'world', world: world.id, map: u.map }), label: u.instance.name, group: world.name, note: fromGraph(u.instance) }))
    ])
  ]
}

/** A text setting holding a map reference (`writeMapRef`): every Blueprint, then each World's maps with its Active Map. */
export function MapRefParamControl({ value, label, onChange }: ParamControlProps) {
  const maps = useLive(loadOptions, 'maps.changed') ?? []
  return <BrowsePick value={value || null} options={maps} placeholder={`Pick a ${label.toLowerCase()}`} searchable onChange={(v) => onChange(v ?? '')} />
}

registerParamControl({ id: MAP_REF_CONTROL, component: MapRefParamControl })
