import { cleanVisualEffects } from '@shared/visualEffects'
import { VisualEffectsPicker } from '../../backdrop/VisualEffectsPicker'
import { registerParamEditor } from './registry'

registerParamEditor('visualEffects', {
  wide: true,
  Editor: ({ value, onChange }) => {
    const effects = cleanVisualEffects(value)
    return <VisualEffectsPicker effects={effects} onChange={onChange} compact />
  }
})
