import { Input } from '../../ui'
import { LinkTextarea } from '../../data/LinkTextarea'
import { registerParamEditor } from './registry'

registerParamEditor('text', {
  Editor: ({ spec, value, onChange }) => {
    const text = typeof value === 'string' ? value : ''
    return spec.long ? <LinkTextarea value={text} onValue={onChange} className="min-h-20" /> : <Input value={text} onChange={(e) => onChange(e.target.value)} />
  },
  wide: (spec) => spec.long === true
})
