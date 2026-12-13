import { DEFAULT_SKIES, SKY_PHASES } from '@shared/themeLook'
import { HexColor, Toggle } from '../../ui'
import { InspectorSection, PropRow } from './InspectorSection'
import type { SectionProps } from './edit'

export function SkiesPage({ draft, set }: SectionProps) {
  const skies = draft.skies
  return (
    <InspectorSection title="Sky phase colours" hint="Sun and moon orb colours through the day.">
      <PropRow label="Own sun & moon" hint="Off uses Seven's defaults." changed={skies !== null} onReset={() => set({ skies: null })}>
        <Toggle checked={skies !== null} onChange={(on) => set({ skies: on ? DEFAULT_SKIES : null })} />
      </PropRow>
      {skies && (
        <div className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
          {SKY_PHASES.map((p) => (
            <PropRow key={p} label={p[0].toUpperCase() + p.slice(1)}>
              <HexColor value={skies[p].orb} onChange={(orb) => set({ skies: { ...skies, [p]: { orb } } })} />
            </PropRow>
          ))}
        </div>
      )}
    </InspectorSection>
  )
}
