import { BrowsePick } from '../../ui/BrowsePick'
import { kindUi } from '../../../registries/kinds'
import { useEntryOptions } from '../useEntryOptions'
import { registerParamEditor, type ParamEditorProps } from './registry'

function EntryList({ spec, value, onChange }: ParamEditorProps) {
  const options = useEntryOptions(spec.entryKind ?? '')
  return <BrowsePick value={typeof value === 'string' && value ? value : null} options={options} placeholder="None" onChange={(id) => onChange(id ?? '')} />
}

function EntryPick(props: ParamEditorProps) {
  const { spec, value, values, onChange } = props
  const Choose = spec.entryKind ? kindUi(spec.entryKind).Choose : undefined
  if (!Choose) return <EntryList {...props} />
  return <Choose world={spec.world && String(values?.[spec.world] ?? '')} value={typeof value === 'string' ? value : ''} onChange={onChange} placeholder="None" />
}

registerParamEditor('entry', { Editor: EntryPick })
