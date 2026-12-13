import { HEADING_MARK, ORNAMENT_BOUNDS, lookOptions, lookSlots, standardLook } from '@shared/themeLook'
import { Input, Select, Toggle } from '../../ui'
import { RangeTune } from './RangeTune'
import { InspectorSection, PropRow } from './InspectorSection'
import { withKey, type SectionProps } from './edit'

const SLOT_TITLES = new Map([
  ['frame', 'Panel edges'],
  ['active', 'Active tab'],
  ['hover', 'Card hover'],
  ['heading', 'Document headings']
])

export function OrnamentsPage({ draft, set, defaults }: SectionProps) {
  const o = draft.ornament
  return (
    <>
      <InspectorSection title="Component styles" hint="Visual treatment for frames, active tabs, hovers and headings.">
        {lookSlots().map((slot) => {
          const opts = lookOptions(slot)
          const chosen = draft.options[slot] ?? standardLook(slot)?.id ?? ''
          const activeOpt = opts.find((opt) => opt.id === chosen)
          return (
            <PropRow
              key={slot}
              label={SLOT_TITLES.get(slot) ?? slot}
              hint={activeOpt?.description}
              changed={slot in draft.options}
              onReset={() => set({ options: withKey(draft.options, slot, null) })}
            >
              <span className="w-44">
                <Select
                  value={chosen}
                  options={opts.map((opt) => ({ value: opt.id, label: opt.name }))}
                  onChange={(id) => {
                    const picked = opts.find((opt) => opt.id === id)
                    set({ options: withKey(draft.options, slot, picked?.standard ? null : id) })
                  }}
                />
              </span>
            </PropRow>
          )
        })}
      </InspectorSection>
      <InspectorSection title="Marks & overlays">
        <PropRow
          label="Heading mark"
          hint="Up to four characters before document headings."
          changed={o.headingMark !== undefined}
          onReset={() => set({ ornament: { ...o, headingMark: undefined } })}
        >
          <Input
            value={o.headingMark ?? ''}
            placeholder={defaults.ornament?.headingMark}
            maxLength={4}
            onChange={(e) => HEADING_MARK.test(e.target.value) && set({ ornament: { ...o, headingMark: e.target.value } })}
            className="h-7 w-24 font-mono text-[12px]"
          />
        </PropRow>
        <RangeTune label="Scanlines" hint="Fine lines over records and screens." value={o.scanlines} fallback={defaults.ornament?.scanlines} bounds={ORNAMENT_BOUNDS.scanlines} step={0.05} onChange={(scanlines) => set({ ornament: { ...o, scanlines } })} />
        <RangeTune label="Vignette" hint="Darkened edges on full-window screens." value={o.vignette} fallback={defaults.ornament?.vignette} bounds={ORNAMENT_BOUNDS.vignette} step={0.05} onChange={(vignette) => set({ ornament: { ...o, vignette } })} />
      </InspectorSection>
      <InspectorSection title="Motion">
        <PropRow label="Decoding text" hint="Titles scramble into place." changed={!draft.motion.decode} onReset={() => set({ motion: { ...draft.motion, decode: true } })}>
          <Toggle checked={draft.motion.decode} onChange={(decode) => set({ motion: { ...draft.motion, decode } })} />
        </PropRow>
        <PropRow label="Glitch effects" hint="Flickers and glitches on reveals and errors." changed={!draft.motion.glitch} onReset={() => set({ motion: { ...draft.motion, glitch: true } })}>
          <Toggle checked={draft.motion.glitch} onChange={(glitch) => set({ motion: { ...draft.motion, glitch } })} />
        </PropRow>
      </InspectorSection>
    </>
  )
}
