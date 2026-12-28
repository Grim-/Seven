import { WorldPlacePick } from '../../worlds/WorldPlacePick'
import { useWorldScope } from '../worldScope'
import { registerParamEditor, type ParamEditorProps } from './registry'

function WorldPlaceParam({ value, onChange }: ParamEditorProps) {
  const world = useWorldScope()
  return <WorldPlacePick world={world ?? ''} value={typeof value === 'string' && value ? value : null} placeholder={world ? 'Choose a place…' : 'Open in a world to choose'} onChange={(place) => onChange(place ?? '')} />
}

registerParamEditor('worldPlace', { Editor: WorldPlaceParam })
