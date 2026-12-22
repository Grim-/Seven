import { ZONE_MOOD_PRESETS } from '@shared/game/components/zone/ZoneAtmosphere'
import { registerPortEditor, type PortEditorProps } from '../../registry'
import { PortPick, refShown } from '../PortPick'

const MOOD_OPTIONS = ZONE_MOOD_PRESETS.map((m) => ({
  value: m,
  label: m === 'none' ? 'None (Use Weather Default)' : m.charAt(0).toUpperCase() + m.slice(1),
  group: 'Mood Light'
}))

function MoodPortEditor({ spec, value, onChange }: PortEditorProps) {
  return <PortPick spec={spec} value={refShown(spec, value) || 'none'} options={MOOD_OPTIONS} onChange={(next) => onChange(next || 'none')} />
}

registerPortEditor({ id: 'mood', component: MoodPortEditor })
