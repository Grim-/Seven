import { SEVEN_THEME, SKY_MODES, type SkyMode } from '@shared/theme'
import { glowStops } from '@shared/gradient'
import { GradientField, ScrubNumber, Select, Toggle } from '../../ui'
import { useRoleColours } from '../../../lib/skins/useRoleColours'
import { InspectorSection, PropRow } from './InspectorSection'
import type { SectionProps } from './edit'

const SKY_LABELS: Record<SkyMode, string> = { off: 'No sky', clock: 'Follow time of day', dawn: 'Dawn', day: 'Day', dusk: 'Dusk', night: 'Night' }

export function SkyLightPage({ draft, set }: SectionProps) {
  const roles = useRoleColours()
  const light = draft.light
  const accent = (draft.colours.accent ?? roles.colours.accent).slice(0, 7)
  return (
    <InspectorSection title="Sky & mood light">
      <PropRow label="Sky" hint="Sun, moon and stars over the background." changed={draft.sky !== SEVEN_THEME.sky} onReset={() => set({ sky: SEVEN_THEME.sky })}>
        <span className="w-48">
          <Select value={draft.sky} options={SKY_MODES.map((m) => ({ value: m, label: SKY_LABELS[m] }))} onChange={(v) => set({ sky: v as SkyMode })} />
        </span>
      </PropRow>
      <PropRow label="Mood light" hint="Soft glow from the bottom middle over everything." changed={Boolean(light)} onReset={() => set({ light: null })}>
        <Toggle checked={Boolean(light)} onChange={(on) => set({ light: on ? { stops: glowStops([accent]), strength: 0.3 } : null })} label={light ? 'On' : 'Off'} />
      </PropRow>
      {light && (
        <>
          <PropRow label="Light colours" stack>
            <GradientField stops={light.stops} newColour={accent} onChange={(stops) => set({ light: stops.length ? { ...light, stops } : null })} />
          </PropRow>
          <PropRow label="Strength">
            <ScrubNumber value={Math.round(light.strength * 100)} min={0} max={100} unit="%" defaultValue={30} onChange={(v) => set({ light: { ...light, strength: v / 100 } })} className="w-28" />
          </PropRow>
        </>
      )}
    </InspectorSection>
  )
}
