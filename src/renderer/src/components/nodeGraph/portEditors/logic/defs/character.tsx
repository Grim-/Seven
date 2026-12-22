import { SheetSelect } from '../../../../data/sheet/SheetSelect'
import { registerPortEditor, type PortEditorProps } from '../../registry'
import { refShown } from '../PortPick'

function CharacterPortEditor({ spec, value, onChange }: PortEditorProps) {
  return (
    <div className="w-36">
      <SheetSelect value={refShown(spec, value) || null} noneLabel={spec.label} onChange={(id) => onChange(id ?? '')} />
    </div>
  )
}

registerPortEditor({ id: 'character', component: CharacterPortEditor })
