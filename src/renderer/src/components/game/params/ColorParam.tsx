import { HexColor } from '../../ui'
import { registerParamEditor } from './registry'

registerParamEditor('color', {
  Editor: ({ spec, value, onChange }) => <HexColor value={typeof value === 'string' ? value : String(spec.default)} onChange={onChange} />
})
