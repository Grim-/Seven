import { COLOUR_NAMES, MAIN_COLOURS, SCHEME_NAMES, TINT_NAMES, type SkinColour } from '@shared/themeLook'
import { useRoleColours } from '../../../lib/skins/useRoleColours'
import { ChoiceTune } from './ChoiceTune'
import { ColorTune } from './ColorTune'
import { InspectorSection } from './InspectorSection'
import { withKey, type SectionProps } from './edit'

const LEFT_GROUPS: { title: string; hint: string; ids: SkinColour[] }[] = [
  { title: 'Surfaces', hint: 'Panels, cards and fields on the ground.', ids: ['sidebar', 'panel', 'card', 'card-hover', 'well'] },
  { title: 'Text', hint: 'Fainter text, and text drawn on a filled accent.', ids: ['dim', 'faint', 'on-accent'] },
  { title: 'Lines', hint: 'Borders, rules and dividers.', ids: ['line', 'line-strong', 'line-hover'] }
]

const RIGHT_GROUPS: { title: string; hint: string; ids: SkinColour[] }[] = [
  { title: 'Accents', hint: 'Darker and text shades of the accents.', ids: ['accent-dark', 'secondary-ink'] },
  { title: 'Status', hint: 'Errors, warnings and things that went well.', ids: ['alert', 'warn', 'ok'] },
  { title: 'Shadow & scrim', hint: 'Shadows and the veil behind dialogs.', ids: ['shade', 'scrim'] }
]

const LABEL = new Map(COLOUR_NAMES.map((c) => [c.id, c.label]))

export function ColoursPage({ draft, set }: SectionProps) {
  const roles = useRoleColours()
  const colour = (id: SkinColour, v: string | null) => set({ colours: withKey(draft.colours, id, v) })
  const tune = (id: SkinColour) => (
    <ColorTune
      key={id}
      label={LABEL.get(id) ?? id}
      value={draft.colours[id] ?? null}
      fallback={roles.colours[id]}
      alpha
      onChange={(v) => colour(id, v)}
    />
  )

  return (
    <div className="grid grid-cols-1 items-start gap-x-6 gap-y-3 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-3">
        <InspectorSection title="Core palette" hint="Main colours — unset roles derive from these.">
          {MAIN_COLOURS.map(tune)}
          <ChoiceTune
            label="Light or dark"
            hint="Sets native control styling (dropdowns, scrollbars)."
            value={draft.scheme ?? undefined}
            fallback="dark"
            options={SCHEME_NAMES}
            onChange={(scheme) => set({ scheme: scheme ?? null })}
          />
        </InspectorSection>
        {LEFT_GROUPS.map((g) => (
          <InspectorSection key={g.title} title={g.title} hint={g.hint}>
            {g.ids.map(tune)}
          </InspectorSection>
        ))}
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        {RIGHT_GROUPS.map((g) => (
          <InspectorSection key={g.title} title={g.title} hint={g.hint}>
            {g.ids.map(tune)}
          </InspectorSection>
        ))}
        <InspectorSection title="Tints" hint="Coloured tags, badges and game categories.">
          <div className="grid grid-cols-1 gap-x-4 gap-y-0.5 sm:grid-cols-2">
            {TINT_NAMES.map((t) => (
              <ColorTune
                key={t.id}
                label={t.label}
                value={draft.tints[t.id] ?? null}
                alpha
                onChange={(v) => set({ tints: withKey(draft.tints, t.id, v) })}
              />
            ))}
          </div>
        </InspectorSection>
      </div>
    </div>
  )
}
