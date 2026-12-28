import { useMemo, useState, type ReactNode } from 'react'
import { Palette, Type } from 'lucide-react'
import {
  COLOUR_NAMES,
  FONT_NAMES,
  LETTERING_BOUNDS,
  NUMERAL_NAMES,
  SCHEME_NAMES,
  TYPE_NAMES,
  type SkinColour,
  type SkinTint
} from '@shared/themeLook'
import { Fold, HexColor, Segmented, StatusBadge } from '../../ui'
import { useRoleColours } from '../../../lib/skins/useRoleColours'
import { contrastRatio } from '../../../lib/cssColors'
import { cn } from '../../../lib/cn'
import { InspectorSection } from './InspectorSection'
import { RangeTune } from './RangeTune'
import { SwatchChip, TintPairChip } from './SwatchChip'
import { FontRoleSpecimen, TextColorSpecimen, TypeRoleSpecimen } from './TextSpecimen'
import { matchesSectionQuery } from './searchIndex'
import { withKey, type SectionProps } from './edit'

type LookSubTab = 'colours' | 'typography'

const LABEL = new Map(COLOUR_NAMES.map((c) => [c.id, c.label]))

const SURFACE_IDS: SkinColour[] = ['bg', 'sidebar', 'panel', 'surface', 'card', 'card-hover', 'well']
const BORDER_IDS: SkinColour[] = ['line', 'line-strong', 'line-hover', 'shade', 'scrim']
const ACCENT_IDS: SkinColour[] = ['accent', 'accent-soft', 'accent-dark', 'secondary', 'secondary-ink']
const STATUS_IDS: SkinColour[] = ['alert', 'warn', 'ok']

interface TintSpec {
  label: string
  fill: SkinTint
  ink?: SkinTint
}

const TINT_SPECS: TintSpec[] = [
  { label: 'Cyan', fill: 'cyan' },
  { label: 'Teal', fill: 'teal' },
  { label: 'Purple', fill: 'purple', ink: 'purple-ink' },
  { label: 'Red', fill: 'red', ink: 'red-ink' },
  { label: 'Amber', fill: 'amber', ink: 'amber-ink' },
  { label: 'Green', fill: 'green', ink: 'green-ink' },
  { label: 'Sky', fill: 'sky', ink: 'sky-ink' },
  { label: 'Yellow', fill: 'yellow', ink: 'yellow-ink' },
  { label: 'Orange', fill: 'orange' }
]

/** Clickable region inside the miniature Seven app preview that opens HexColor's popover for that role. */
function ClickableRole({
  role,
  value,
  fallback,
  onChange,
  disabled,
  className,
  children
}: {
  role: SkinColour
  value: string | null
  fallback: string
  onChange: (v: string | null) => void
  disabled?: boolean
  className?: string
  children: (hex: string) => ReactNode
}) {
  const title = LABEL.get(role) ?? role
  return (
    <HexColor
      value={value}
      placeholder={fallback}
      alpha
      disabled={disabled}
      title={title}
      changed={value !== null}
      onReset={() => onChange(null)}
      onChange={onChange}
      rootClassName={className}
      triggerClassName="w-full h-full"
      trigger={({ hex }) => <>{children(hex)}</>}
    />
  )
}

export function LookPage(props: SectionProps & { fixedTab?: LookSubTab }) {
  const { draft, set, defaults, readOnly = false, query, fixedTab } = props
  const roles = useRoleColours()
  const [subTab, setSubTab] = useState<LookSubTab>(fixedTab ?? 'colours')

  const colour = (id: SkinColour, v: string | null) => set({ colours: withKey(draft.colours, id, v) })
  const tint = (id: SkinTint, v: string | null) => set({ tints: withKey(draft.tints, id, v) })
  const c = (id: SkinColour) => draft.colours[id] ?? roles.colours[id]

  const contrast = useMemo(
    () => contrastRatio(roles.colours.panel, roles.colours.ink, roles.colours.bg),
    [roles.colours.panel, roles.colours.ink, roles.colours.bg]
  )

  const lettering = draft.lettering
  const baseLettering = defaults.lettering ?? {}
  const letteringChanged =
    lettering.capsSpacing !== undefined || lettering.sizeAdjust !== undefined || draft.numerals !== null

  const matchesColours = matchesSectionQuery(
    query,
    'surfaces borders ground sidebar panel card hover field line strong shadow dimming scrim light dark scheme accent soft secondary alert warning ok status tints cyan teal purple red amber green sky yellow orange'
  )
  const matchesType = matchesSectionQuery(
    query,
    'text dim faint on accent typography font family controls labels headings reading numbers eyebrow field label panel title view heading size weight tracking case capitals lettering numerals'
  )

  // If fixedTab is provided (separate Palette / Type tabs), lock to it; otherwise auto-switch on search
  const activeSubTab: LookSubTab =
    fixedTab ??
    (query && matchesType && !matchesColours ? 'typography' : query && matchesColours && !matchesType ? 'colours' : subTab)

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {/* Focused Look sub-tabs (hidden when split into Palette / Type tabs) + Dark/Light toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/25 pb-2">
        {!fixedTab ? (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSubTab('colours')}
              className={cn(
                'inline-flex h-7 items-center gap-1.5 border px-2.5 font-label text-[10.5px] caps-12 transition-colors cursor-pointer',
                activeSubTab === 'colours'
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-line/40 tone-panel-40 text-dim hover:border-line hover:text-ink'
              )}
            >
              <Palette className="h-3 w-3" />
              Colours
            </button>
            <button
              type="button"
              onClick={() => setSubTab('typography')}
              className={cn(
                'inline-flex h-7 items-center gap-1.5 border px-2.5 font-label text-[10.5px] caps-12 transition-colors cursor-pointer',
                activeSubTab === 'typography'
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-line/40 tone-panel-40 text-dim hover:border-line hover:text-ink'
              )}
            >
              <Type className="h-3 w-3" />
              Typography
            </button>
          </div>
        ) : (
          <span className="font-label text-[10.5px] caps-12 text-dim">
            {fixedTab === 'colours' ? 'Palette & surfaces' : 'Text & typography'}
          </span>
        )}

        <div className="flex items-center gap-2">
          {contrast !== null && (
            <StatusBadge tone={contrast >= 4.5 ? 'ok' : contrast >= 3 ? 'warn' : 'error'}>
              {contrast}:1 {contrast >= 7 ? 'AAA' : contrast >= 4.5 ? 'AA' : 'Low'}
            </StatusBadge>
          )}
          <Segmented
            value={draft.scheme ?? 'dark'}
            options={SCHEME_NAMES.map((s) => ({ value: s.id, label: s.label }))}
            onChange={(scheme) => !readOnly && set({ scheme: scheme === 'dark' ? null : scheme })}
          />
        </div>
      </div>

      {activeSubTab === 'colours' ? (
        <div className="flex min-w-0 flex-col gap-3">
          {/* Miniature live Seven workspace preview — click any part to edit its colour */}
          <div
            className="overflow-hidden border shadow-panel"
            style={{ backgroundColor: c('bg'), borderColor: c('line') }}
          >
            {/* Mini title bar */}
            <div
              className="flex items-center justify-between border-b px-2.5 py-1"
              style={{ backgroundColor: c('sidebar'), borderColor: c('line') }}
            >
              <span className="font-label text-[9.5px] font-semibold caps-12" style={{ color: c('ink') }}>
                // SEVEN · Click any surface or chip below
              </span>
              <div className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c('ok') }} />
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c('warn') }} />
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c('alert') }} />
              </div>
            </div>

            {/* Mini workspace body: Sidebar + Panel */}
            <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2 p-2">
              {/* Mini Sidebar */}
              <ClickableRole
                role="sidebar"
                value={draft.colours.sidebar ?? null}
                fallback={roles.colours.sidebar}
                onChange={(v) => colour('sidebar', v)}
                disabled={readOnly}
              >
                {(sidebarHex) => (
                  <div
                    className="flex h-full w-full flex-col gap-1.5 border p-2 transition-colors hover:ring-1 hover:ring-accent"
                    style={{ backgroundColor: sidebarHex, borderColor: c('line') }}
                  >
                    <span className="font-label text-[9px] caps-12" style={{ color: c('faint') }}>
                      Sidebar
                    </span>
                    <div
                      className="border-l-2 px-1.5 py-0.5 font-ui text-[10px]"
                      style={{ borderColor: c('accent'), backgroundColor: c('card-hover'), color: c('ink') }}
                    >
                      Active item
                    </div>
                    <div className="px-1.5 py-0.5 font-ui text-[10px]" style={{ color: c('dim') }}>
                      Secondary
                    </div>
                  </div>
                )}
              </ClickableRole>

              {/* Mini Panel */}
              <div
                className="flex min-w-0 flex-col gap-2 border p-2.5"
                style={{ backgroundColor: c('panel'), borderColor: c('line-strong') }}
              >
                <div className="flex items-center justify-between gap-2 border-b pb-1.5" style={{ borderColor: c('line') }}>
                  <span className="font-heading text-[11.5px] font-semibold" style={{ color: c('ink') }}>
                    Panel heading
                  </span>
                  <div className="flex items-center gap-1">
                    <span
                      className="border px-1.5 py-0.5 font-label text-[9px] caps"
                      style={{ borderColor: c('secondary'), color: c('secondary-ink') }}
                    >
                      Tag
                    </span>
                    <span
                      className="px-2 py-0.5 font-label text-[9px] font-semibold caps"
                      style={{ backgroundColor: c('accent'), color: c('on-accent') }}
                    >
                      Action
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <ClickableRole
                    role="card"
                    value={draft.colours.card ?? null}
                    fallback={roles.colours.card}
                    onChange={(v) => colour('card', v)}
                    disabled={readOnly}
                  >
                    {(cardHex) => (
                      <div
                        className="flex w-full flex-col gap-0.5 border p-2 transition-colors hover:ring-1 hover:ring-accent"
                        style={{ backgroundColor: cardHex, borderColor: c('line') }}
                      >
                        <span className="font-ui text-[10.5px] font-medium" style={{ color: c('ink') }}>
                          Card
                        </span>
                        <span className="font-ui text-[9.5px]" style={{ color: c('dim') }}>
                          Dim caption
                        </span>
                      </div>
                    )}
                  </ClickableRole>

                  <ClickableRole
                    role="card-hover"
                    value={draft.colours['card-hover'] ?? null}
                    fallback={roles.colours['card-hover']}
                    onChange={(v) => colour('card-hover', v)}
                    disabled={readOnly}
                  >
                    {(hoverHex) => (
                      <div
                        className="flex w-full flex-col gap-0.5 border p-2 transition-colors hover:ring-1 hover:ring-accent"
                        style={{ backgroundColor: hoverHex, borderColor: c('line-hover') }}
                      >
                        <span className="font-ui text-[10.5px] font-medium" style={{ color: c('ink') }}>
                          Card hover
                        </span>
                        <span className="font-ui text-[9.5px]" style={{ color: c('faint') }}>
                          Faint hint
                        </span>
                      </div>
                    )}
                  </ClickableRole>
                </div>

                <ClickableRole
                  role="well"
                  value={draft.colours.well ?? null}
                  fallback={roles.colours.well}
                  onChange={(v) => colour('well', v)}
                  disabled={readOnly}
                >
                  {(wellHex) => (
                    <div
                      className="flex w-full items-center justify-between border px-2 py-1 transition-colors hover:ring-1 hover:ring-accent"
                      style={{ backgroundColor: wellHex, borderColor: c('line') }}
                    >
                      <span className="font-ui text-[10px]" style={{ color: c('faint') }}>
                        Input field / recessed well…
                      </span>
                      <span className="font-data text-[9.5px]" style={{ color: c('dim') }}>
                        0123
                      </span>
                    </div>
                  )}
                </ClickableRole>
              </div>
            </div>
          </div>

          {/* Compact SwatchChip strips for every colour group */}
          <InspectorSection title="Surfaces & borders" hint="Click any chip to tune colour and opacity.">
            <div className="flex flex-wrap gap-1.5">
              {SURFACE_IDS.map((id) => (
                <SwatchChip
                  key={id}
                  label={LABEL.get(id) ?? id}
                  value={draft.colours[id] ?? null}
                  fallback={roles.colours[id]}
                  onChange={(v) => colour(id, v)}
                  disabled={readOnly}
                />
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {BORDER_IDS.map((id) => (
                <SwatchChip
                  key={id}
                  label={LABEL.get(id) ?? id}
                  value={draft.colours[id] ?? null}
                  fallback={roles.colours[id]}
                  onChange={(v) => colour(id, v)}
                  disabled={readOnly}
                />
              ))}
            </div>
          </InspectorSection>

          <InspectorSection title="Accents & status" hint="Main interactive accents and feedback states.">
            <div className="flex flex-wrap gap-1.5">
              {ACCENT_IDS.map((id) => (
                <SwatchChip
                  key={id}
                  label={LABEL.get(id) ?? id}
                  value={draft.colours[id] ?? null}
                  fallback={roles.colours[id]}
                  onChange={(v) => colour(id, v)}
                  disabled={readOnly}
                />
              ))}
              {STATUS_IDS.map((id) => (
                <SwatchChip
                  key={id}
                  label={LABEL.get(id) ?? id}
                  value={draft.colours[id] ?? null}
                  fallback={roles.colours[id]}
                  onChange={(v) => colour(id, v)}
                  disabled={readOnly}
                />
              ))}
            </div>
          </InspectorSection>

          <InspectorSection title="Tints" hint="Coloured tags, badges and game categories. Click a badge to edit fill and text.">
            <div className="flex flex-wrap gap-1.5">
              {TINT_SPECS.map((t) => (
                <TintPairChip
                  key={t.fill}
                  label={t.label}
                  fillValue={draft.tints[t.fill] ?? null}
                  inkValue={t.ink ? (draft.tints[t.ink] ?? null) : undefined}
                  onFillChange={(v) => tint(t.fill, v)}
                  onInkChange={t.ink ? (v) => tint(t.ink!, v) : undefined}
                  disabled={readOnly}
                />
              ))}
            </div>
          </InspectorSection>
        </div>
      ) : (
        <div className="flex min-w-0 flex-col gap-3">
          {/* Text colours as live words */}
          <InspectorSection title="Text colours" hint="Each label renders in its live colour on its real background.">
            <div className="flex flex-wrap gap-1.5">
              <TextColorSpecimen
                label="Text"
                value={draft.colours.ink ?? null}
                fallback={roles.colours.ink}
                background={roles.colours.panel}
                onChange={(v) => colour('ink', v)}
                disabled={readOnly}
              />
              <TextColorSpecimen
                label="Dim text"
                value={draft.colours.dim ?? null}
                fallback={roles.colours.dim}
                background={roles.colours.panel}
                onChange={(v) => colour('dim', v)}
                disabled={readOnly}
              />
              <TextColorSpecimen
                label="Faint text"
                value={draft.colours.faint ?? null}
                fallback={roles.colours.faint}
                background={roles.colours.panel}
                onChange={(v) => colour('faint', v)}
                disabled={readOnly}
              />
              <TextColorSpecimen
                label="On accent"
                value={draft.colours['on-accent'] ?? null}
                fallback={roles.colours['on-accent']}
                background={roles.colours.accent}
                onChange={(v) => colour('on-accent', v)}
                disabled={readOnly}
              />
            </div>
          </InspectorSection>

          <div className="grid grid-cols-1 items-start gap-x-5 gap-y-3 @2xl:grid-cols-2">
            <InspectorSection title="Text styles" hint="Click any role to tune its font, size, weight, tracking and case.">
              <div className="flex flex-col gap-1">
                {TYPE_NAMES.map((t) => (
                  <TypeRoleSpecimen key={t.id} role={t.id} label={t.label} {...props} disabled={readOnly} />
                ))}
              </div>
            </InspectorSection>

            <InspectorSection title="Font families" hint="Click any role to change its font stack or upload a font file.">
              <div className="flex flex-col gap-1">
                {FONT_NAMES.map((f) => (
                  <FontRoleSpecimen key={f.id} role={f.id} label={f.label} {...props} disabled={readOnly} />
                ))}
              </div>
            </InspectorSection>
          </div>

          <Fold label="Lettering & numerals" note={letteringChanged ? 'edited' : undefined}>
            <div className="flex flex-col gap-1.5 pt-1">
              <RangeTune
                label="Capitals spacing"
                hint="Multiplier for letter spacing on uppercase labels. 0 disables it."
                value={lettering.capsSpacing}
                fallback={baseLettering.capsSpacing ?? 1}
                bounds={LETTERING_BOUNDS.capsSpacing}
                step={0.05}
                onChange={(v) => !readOnly && set({ lettering: withKey(lettering, 'capsSpacing', v) })}
              />
              <RangeTune
                label="Size balance"
                hint="Normalises x-height across different font families."
                value={lettering.sizeAdjust}
                fallback={baseLettering.sizeAdjust ?? 0.5}
                bounds={LETTERING_BOUNDS.sizeAdjust}
                step={0.01}
                onChange={(v) => !readOnly && set({ lettering: withKey(lettering, 'sizeAdjust', v) })}
              />
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="font-ui text-[11.5px] text-ink/90">Numbers</span>
                <Segmented
                  value={draft.numerals ?? 'normal'}
                  options={NUMERAL_NAMES.map((n) => ({ value: n.id, label: n.label }))}
                  onChange={(numerals) => !readOnly && set({ numerals: numerals === 'normal' ? null : numerals })}
                />
              </div>
            </div>
          </Fold>
        </div>
      )}
    </div>
  )
}
