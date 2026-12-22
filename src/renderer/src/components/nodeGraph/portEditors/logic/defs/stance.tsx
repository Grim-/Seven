import { FACTION_STANCES } from '@shared/game/factions'
import { registerPortEditor, type PortEditorProps } from '../../registry'
import { PortPick, refShown } from '../PortPick'

const STANCE_OPTIONS = FACTION_STANCES.map((s) => ({ value: s, label: s.charAt(0).toUpperCase() + s.slice(1), group: 'Stance' }))

function StancePortEditor({ spec, value, onChange }: PortEditorProps) {
  return <PortPick spec={spec} value={refShown(spec, value)} options={STANCE_OPTIONS} clearable={spec.optional} onChange={onChange} />
}

registerPortEditor({ id: 'stance', component: StancePortEditor })
