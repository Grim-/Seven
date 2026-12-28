import { MAP_REF_CONTROL } from '@shared/mapGen/controls'
import { BrowsePick } from '../../ui/BrowsePick'
import { registerParamControl, type ParamControlProps } from '../../canvasEditor/paramControls'
import { useLive } from '../../../lib/useLive'
import { loadMapRefOptions } from './mapRefOptions'

/** A text setting holding a map reference (`writeMapRef`): every Blueprint, then each World's maps with its Active Map, each with the maps inside it. */
export function MapRefParamControl({ value, label, onChange }: ParamControlProps) {
  const maps = useLive(loadMapRefOptions, ['maps.changed', 'worlds.changed']) ?? []
  return <BrowsePick value={value || null} options={maps} placeholder={`Pick a ${label.toLowerCase()}`} searchable onChange={(v) => onChange(v ?? '')} />
}

registerParamControl({ id: MAP_REF_CONTROL, component: MapRefParamControl })
