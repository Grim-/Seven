import { BUILTIN_WEATHER_DEFS } from '@shared/game/weather'
import { registerPortEditor, type PortEditorProps } from '../../registry'
import { PortPick, refShown } from '../PortPick'

const WEATHER_OPTIONS = BUILTIN_WEATHER_DEFS.map((w) => ({ value: w.id, label: w.label, group: 'Weather', note: w.description }))

function WeatherPortEditor({ spec, value, onChange }: PortEditorProps) {
  return <PortPick spec={spec} value={refShown(spec, value)} options={WEATHER_OPTIONS} onChange={onChange} />
}

registerPortEditor({ id: 'weather', component: WeatherPortEditor })
