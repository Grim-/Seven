import { useWorldMapOutlines } from '../../maps/useMap'
import { BrowsePick } from '../../ui'
import { useWorldScope } from '../worldScope'
import { registerParamEditor, type ParamEditorProps } from './registry'

/** One of a place's doors, wherever that place stands in the world. */
function PlaceDoorParam({ spec, value, values, onChange }: ParamEditorProps) {
  const place = String((spec.host && values?.[spec.host]) ?? '')
  const atlas = useWorldMapOutlines(useWorldScope())
  const options = (atlas?.uses ?? []).flatMap((use) => (use.entrances?.[place]?.doors ?? []).map((door) => ({ value: door.id, label: door.label, group: use.instance.name })))
  return <BrowsePick value={typeof value === 'string' && value ? value : null} options={options} placeholder={place && atlas && !options.length ? 'This place has no door' : 'First door'} onChange={(door) => onChange(door ?? '')} />
}

registerParamEditor('placeDoor', { Editor: PlaceDoorParam })
