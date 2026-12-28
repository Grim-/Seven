import { MapSpacePick } from '../../maps/MapSpacePick'
import { useMapIn } from '../../maps/useMap'
import { useWorldScope } from '../worldScope'
import { registerParamEditor, type ParamEditorProps } from './registry'

function MapSpaceParam({ spec, value, values, onChange }: ParamEditorProps) {
  const world = useWorldScope()
  const host = spec.host ? values?.[spec.host] : ''
  const map = useMapIn(world, typeof host === 'string' ? host : '')
  return <MapSpacePick map={map} value={typeof value === 'string' ? value : ''} onChange={onChange} />
}

registerParamEditor('mapSpace', { Editor: MapSpaceParam })
