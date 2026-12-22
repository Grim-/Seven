import { FactionSelect } from '../../../../factions/FactionSelect'
import { registerPortEditor, type PortEditorProps } from '../../registry'
import { refShown } from '../PortPick'

function FactionPortEditor({ spec, value, onChange }: PortEditorProps) {
  return (
    <div className="w-36">
      <FactionSelect value={refShown(spec, value)} placeholder={spec.label} onChange={(next) => onChange(next ?? '')} />
    </div>
  )
}

registerPortEditor({ id: 'faction', component: FactionPortEditor })
