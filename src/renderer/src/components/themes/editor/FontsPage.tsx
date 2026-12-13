import { FONT_NAMES, NUMERAL_NAMES, type FontRole, type LookFont } from '@shared/themeLook'
import { Input } from '../../ui'
import { PictureField } from '../../pictures/PictureField'
import { ChoiceTune } from './ChoiceTune'
import { InspectorSection, PropRow } from './InspectorSection'
import { withKey, type SectionProps } from './edit'

const FAMILY = /^[A-Za-z0-9 ,'"-]{0,200}$/

function FontRow({ role, label, draft, set, defaults }: SectionProps & { role: FontRole; label: string }) {
  const font = draft.fonts[role]
  const change = (next: LookFont | null) => set({ fonts: withKey(draft.fonts, role, next) })
  return (
    <PropRow label={label} changed={font !== undefined} onReset={() => change(null)} stack>
      <div className="flex w-full min-w-0 flex-col gap-1">
        <span className={`font-${role} truncate text-[13.5px] text-ink/90`}>The quick brown fox · 0123456789</span>
        <div className="flex min-w-0 items-center gap-1.5">
          <Input
            value={font?.family ?? ''}
            placeholder={defaults.fonts?.[role]?.family}
            spellCheck={false}
            onChange={(e) => FAMILY.test(e.target.value) && change(e.target.value.trim() ? { family: e.target.value, file: font?.file ?? null } : null)}
            className="h-7 min-w-0 flex-1 font-mono text-[11px]"
          />
          <PictureField
            value={font?.file ?? null}
            options={{ kinds: ['file'], what: 'a font file' }}
            onChange={(file) => change({ family: font?.family || defaults.fonts?.[role]?.family || 'sans-serif', file })}
          />
        </div>
      </div>
    </PropRow>
  )
}

export function FontsPage(props: SectionProps) {
  const { draft, set } = props
  return (
    <InspectorSection title="Font families" hint="A font file goes first so the look stays identical on every machine.">
      <div className="flex flex-col gap-2">
        {FONT_NAMES.map((f) => (
          <FontRow key={f.id} role={f.id} label={f.label} {...props} />
        ))}
      </div>
      <ChoiceTune
        label="Numbers"
        hint="Tabular keeps columns of numbers aligned."
        value={draft.numerals ?? undefined}
        fallback="normal"
        options={NUMERAL_NAMES}
        onChange={(numerals) => set({ numerals: numerals ?? null })}
      />
    </InspectorSection>
  )
}
