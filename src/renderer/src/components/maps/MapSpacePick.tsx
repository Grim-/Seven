import type { MapData } from '@shared/maps'
import { mapSpaces } from '@shared/mapLayers/completeMap'
import { BrowsePick } from '../ui'

/** Picks one of a map's map layers (its spaces). */
export function MapSpacePick({ map, value, onChange, placeholder = 'Map layer…' }: { map: MapData | null; value: string; onChange: (layer: string) => void; placeholder?: string }) {
  const options = (map ? mapSpaces(map) : []).map((l) => ({ value: l.id, label: l.name, group: map?.name ?? '' }))
  return <BrowsePick value={value || null} options={options} placeholder={placeholder} onChange={(v) => onChange(v ?? '')} />
}
