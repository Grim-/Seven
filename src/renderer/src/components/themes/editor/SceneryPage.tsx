import { useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, Layers, Play, RotateCcw } from 'lucide-react'
import { SEVEN_THEME, SKY_MODES, type SkyMode } from '@shared/theme'
import { DEFAULT_SKIES, SKY_PHASES } from '@shared/themeLook'
import { DEFAULT_ANGLE, glowStops } from '@shared/gradient'
import { BACKGROUND_MODULE, CORE_EFFECTS, backgroundInfo, backgroundList, effectSettingsFor } from '@shared/backgrounds'
import type { Backdrop } from '@shared/types'
import { BrowsePick, Button, GradientField, HexColor, ScrubNumber, Toggle } from '../../ui'
import { PictureField } from '../../pictures/PictureField'
import { MEDIA_OPTIONS } from '../../pictures/mediaOptions'
import { SettingControls } from '../../settingSpec/SettingControls'
import { runCue } from '../../shell/ThemeStage'
import { useTools } from '../../../store/tools'
import { useRoleColours } from '../../../lib/skins/useRoleColours'
import { stopsFill } from '../../../lib/gradients'
import { cn } from '../../../lib/cn'
import { InspectorSection, PropRow } from './InspectorSection'
import { matchesSectionQuery } from './searchIndex'
import type { SectionProps } from './edit'

const SKY_LABELS: Record<SkyMode, string> = {
  off: 'No sky',
  clock: 'Follow time of day',
  dawn: 'Dawn',
  day: 'Day',
  dusk: 'Dusk',
  night: 'Night'
}

const SKY_OPTIONS = SKY_MODES.map((m) => ({ value: m, label: SKY_LABELS[m], group: 'Sky' }))

function LayerCard({
  layer,
  title,
  summary,
  active,
  changed,
  preview,
  onReset,
  readOnly,
  defaultOpen = false,
  children
}: {
  layer: string
  title: string
  summary: string
  active: boolean
  changed: boolean
  preview?: ReactNode
  onReset?: () => void
  readOnly?: boolean
  defaultOpen?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div
      data-setting={title}
      data-changed={changed}
      className={cn(
        'flex flex-col border transition-colors',
        changed ? 'border-accent/70 tone-panel-50' : 'border-line/40 tone-panel-40'
      )}
    >
      <div className="flex items-center justify-between gap-2 px-2 py-1.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
        >
          {open ? <ChevronDown className="h-3.5 w-3.5 shrink-0 text-dim" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0 text-dim" />}
          {preview}
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="flex items-center gap-1.5">
              <span className="font-label text-[9.5px] caps text-faint">{layer}</span>
              <span className="truncate font-ui text-[11.5px] font-medium text-ink">{title}</span>
            </span>
            <span className={cn('truncate font-ui text-[10.5px]', active ? 'text-dim' : 'text-faint')}>{summary}</span>
          </span>
        </button>
        {changed && onReset && !readOnly && (
          <button
            type="button"
            title={`Reset ${title}`}
            onClick={onReset}
            className="flex h-6 w-6 shrink-0 items-center justify-center text-dim hover:text-accent cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        )}
      </div>
      {open && <div className="flex flex-col gap-2 border-t border-line/25 p-2.5">{children}</div>}
    </div>
  )
}

export function SceneryPage({ draft, set, readOnly = false, query }: SectionProps) {
  const roles = useRoleColours()
  const addonOn = useTools((s) => s.list.some((m) => m.id === BACKGROUND_MODULE && m.state === 'on'))

  const info = backgroundInfo(draft.effect)
  const effectOptions = [
    ...CORE_EFFECTS.map((e) => ({ value: e.id, label: e.name, group: 'Built-in' })),
    ...(addonOn || info ? backgroundList().map((b) => ({ value: b.id, label: b.name, group: 'Add-on', note: b.description })) : [])
  ]
  const effectValues = info ? effectSettingsFor(info, draft.effectSettings) : {}
  const effectLabel = effectOptions.find((e) => e.value === draft.effect)?.label ?? draft.effect

  const light = draft.light
  const skies = draft.skies
  const accent = (draft.colours.accent ?? roles.colours.accent).slice(0, 7)

  const gradient = draft.gradient
  const angle = gradient?.angle ?? DEFAULT_ANGLE

  const backdrop = draft.backdrop
  const changeBackdrop = (patch: Partial<Backdrop>) => {
    if (readOnly) return
    const next: Backdrop = {
      colors: [],
      image: backdrop?.image ?? null,
      slideshow: backdrop?.slideshow ?? null,
      dim: backdrop?.dim ?? 0.55,
      ...patch
    }
    set({ backdrop: next.image || next.slideshow ? next : null })
  }

  const showEffect = matchesSectionQuery(query, 'animated effect particles shader reactions background scene layers')
  const showSky = matchesSectionQuery(query, 'sky mood light sun moon stars dawn day dusk night orb phase colours scene layers')
  const showGradient = matchesSectionQuery(query, 'gradient overlay stops angle scene layers')
  const showBackdrop = matchesSectionQuery(query, 'backdrop picture video wallpaper darken dim scene layers')
  const showChatFade = matchesSectionQuery(query, 'tabletop chat unpinned fade opacity')

  return (
    <>
      {(showEffect || showSky || showGradient || showBackdrop) && (
        <InspectorSection
          title="Scene layers (top → bottom)"
          hint="Layers composite from top to bottom behind the app."
          actions={<Layers className="h-3.5 w-3.5 text-faint" />}
        >
          <div className="flex flex-col gap-1.5">
            {/* Layer 1: Animated Effect (top) */}
            {showEffect && (
              <LayerCard
                layer="01"
                title="Animated effect"
                summary={effectLabel}
                active={draft.effect !== 'none'}
                changed={draft.effect !== SEVEN_THEME.effect}
                readOnly={readOnly}
                onReset={() => set({ effect: SEVEN_THEME.effect, effectSettings: {} })}
                preview={
                  <span
                    className={cn(
                      'h-5 w-5 shrink-0 border',
                      draft.effect !== 'none' ? 'border-accent bg-accent/20' : 'border-line/50 tone-well-40'
                    )}
                  />
                }
              >
                <PropRow label="Effect" hint={info ? (addonOn ? info.description : 'Backgrounds add-on is off.') : undefined}>
                  <div className="w-full max-w-52">
                    <BrowsePick
                      value={draft.effect}
                      placeholder="Choose effect"
                      disabled={readOnly}
                      clearable={false}
                      options={effectOptions}
                      onChange={(v) => v && !readOnly && set({ effect: v, effectSettings: v === draft.effect ? draft.effectSettings : {} })}
                    />
                  </div>
                </PropRow>
                {info && info.reactions.length > 0 && (
                  <PropRow label="Reactions" hint="Agent cue reactions. Click to preview.">
                    <span className="flex flex-wrap gap-1">
                      {info.reactions.map((r) => (
                        <Button
                          key={r.name}
                          size="sm"
                          variant="secondary"
                          icon={<Play />}
                          title={r.description}
                          onClick={() => runCue({ sound: null, flash: null, shake: false, reaction: r.name })}
                        >
                          {r.name.replace(/_/g, ' ')}
                        </Button>
                      ))}
                    </span>
                  </PropRow>
                )}
                {info && (
                  <SettingControls
                    specs={info.settings}
                    values={effectValues}
                    readOnly={readOnly}
                    onChange={(name, value) => !readOnly && set({ effectSettings: { ...draft.effectSettings, [name]: value as number | string } })}
                  />
                )}
              </LayerCard>
            )}

            {/* Layer 2: Sky & Mood Light */}
            {showSky && (
              <LayerCard
                layer="02"
                title="Sky & mood light"
                summary={`${SKY_LABELS[draft.sky]}${light ? ` · Mood ${Math.round(light.strength * 100)}%` : ''}`}
                active={draft.sky !== 'off' || Boolean(light)}
                changed={draft.sky !== SEVEN_THEME.sky || Boolean(light) || skies !== null}
                readOnly={readOnly}
                onReset={() => set({ sky: SEVEN_THEME.sky, light: null, skies: null })}
                preview={
                  <span
                    className="h-5 w-5 shrink-0 border border-line/50"
                    style={{
                      background: light
                        ? `radial-gradient(circle at 50% 80%, ${light.stops[0]?.color ?? accent}, transparent 75%)`
                        : undefined
                    }}
                  />
                }
              >
                <PropRow label="Sky" hint="Sun, moon and stars over the background.">
                  <div className="w-full max-w-52">
                    <BrowsePick
                      value={draft.sky}
                      placeholder="Choose sky"
                      disabled={readOnly}
                      clearable={false}
                      searchable={false}
                      options={SKY_OPTIONS}
                      onChange={(v) => v && !readOnly && set({ sky: v as SkyMode })}
                    />
                  </div>
                </PropRow>
                <PropRow label="Mood light" hint="Soft glow from the bottom middle over everything.">
                  <Toggle
                    checked={Boolean(light)}
                    disabled={readOnly}
                    onChange={(on) => !readOnly && set({ light: on ? { stops: glowStops([accent]), strength: 0.3 } : null })}
                    label={light ? 'On' : 'Off'}
                  />
                </PropRow>
                {light && (
                  <>
                    <PropRow label="Light colours" stack>
                      <GradientField
                        stops={light.stops}
                        newColour={accent}
                        onChange={(stops) => !readOnly && set({ light: stops.length ? { ...light, stops } : null })}
                      />
                    </PropRow>
                    <PropRow label="Strength">
                      <ScrubNumber
                        value={Math.round(light.strength * 100)}
                        min={0}
                        max={100}
                        unit="%"
                        defaultValue={30}
                        onChange={(v) => !readOnly && set({ light: { ...light, strength: v / 100 } })}
                        className="w-28"
                      />
                    </PropRow>
                  </>
                )}
                <PropRow label="Own sun & moon" hint="Custom orb colours for dawn, day, dusk and night.">
                  <Toggle
                    checked={skies !== null}
                    disabled={readOnly}
                    onChange={(on) => !readOnly && set({ skies: on ? DEFAULT_SKIES : null })}
                  />
                </PropRow>
                {skies && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {SKY_PHASES.map((p) => (
                      <HexColor
                        key={p}
                        compact
                        disabled={readOnly}
                        title={`${p[0].toUpperCase() + p.slice(1)} orb`}
                        value={skies[p].orb}
                        onChange={(orb) => !readOnly && set({ skies: { ...skies, [p]: { orb } } })}
                        trigger={({ hex }) => (
                          <span className="inline-flex h-7 items-center gap-1.5 border border-line/50 tone-panel-50 px-2 font-ui text-[11px] text-ink cursor-pointer hover:border-accent">
                            <span className="h-3 w-3 rounded-full border border-line/60" style={{ background: hex }} />
                            <span>{p[0].toUpperCase() + p.slice(1)}</span>
                          </span>
                        )}
                      />
                    ))}
                  </div>
                )}
              </LayerCard>
            )}

            {/* Layer 3: Gradient Overlay */}
            {showGradient && (
              <LayerCard
                layer="03"
                title="Gradient overlay"
                summary={gradient ? `${gradient.stops.length} stops · ${angle}°` : 'Off'}
                active={Boolean(gradient)}
                changed={Boolean(gradient)}
                readOnly={readOnly}
                onReset={() => set({ gradient: null })}
                preview={
                  <span
                    className="h-5 w-5 shrink-0 border border-line/50"
                    style={{ background: gradient?.stops.length ? stopsFill(gradient.stops, angle) : undefined }}
                  />
                }
              >
                <GradientField
                  stops={gradient?.stops ?? []}
                  newColour={(draft.colours.bg ?? roles.colours.bg).slice(0, 7)}
                  angle={angle}
                  onAngle={(next) => !readOnly && gradient && set({ gradient: { ...gradient, angle: next } })}
                  onChange={(stops) => !readOnly && set({ gradient: stops.length ? { stops, angle } : null })}
                />
              </LayerCard>
            )}

            {/* Layer 4: Backdrop (bottom) */}
            {showBackdrop && (
              <LayerCard
                layer="04"
                title="Backdrop"
                summary={backdrop?.image ? `Media · Dim ${Math.round(backdrop.dim * 100)}%` : 'None'}
                active={Boolean(backdrop?.image)}
                changed={Boolean(backdrop)}
                readOnly={readOnly}
                onReset={() => set({ backdrop: null })}
                defaultOpen={Boolean(backdrop?.image)}
                preview={<span className={cn('h-5 w-5 shrink-0 border', backdrop?.image ? 'border-accent bg-accent/20' : 'border-line/50 tone-well-40')} />}
              >
                <PropRow label="Picture or video" hint="Behind everything, under the sky.">
                  <PictureField
                    compact
                    label="Backdrop"
                    disabled={readOnly}
                    value={backdrop?.image ?? null}
                    options={MEDIA_OPTIONS}
                    onChange={(image) => changeBackdrop({ image })}
                  />
                </PropRow>
                {backdrop && (
                  <PropRow label="Darken">
                    <ScrubNumber
                      value={Math.round(backdrop.dim * 100)}
                      min={0}
                      max={90}
                      unit="%"
                      defaultValue={55}
                      onChange={(v) => changeBackdrop({ dim: v / 100 })}
                      className="w-28"
                    />
                  </PropRow>
                )}
              </LayerCard>
            )}
          </div>
        </InspectorSection>
      )}

      {showChatFade && (
        <InspectorSection title="Tabletop chat">
          <PropRow
            label="Unpinned fade"
            hint="Opacity of the chat stream in Tabletop mode when unpinned and not hovered."
            changed={draft.chatFadeOpacity !== SEVEN_THEME.chatFadeOpacity}
            onReset={() => !readOnly && set({ chatFadeOpacity: SEVEN_THEME.chatFadeOpacity })}
          >
            <ScrubNumber
              value={Math.round(draft.chatFadeOpacity * 100)}
              min={0}
              max={100}
              unit="%"
              defaultValue={Math.round(SEVEN_THEME.chatFadeOpacity * 100)}
              onChange={(v) => !readOnly && set({ chatFadeOpacity: v / 100 })}
              className="w-28"
            />
          </PropRow>
        </InspectorSection>
      )}
    </>
  )
}
