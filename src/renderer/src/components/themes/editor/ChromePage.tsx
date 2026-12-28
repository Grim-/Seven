import { useState } from 'react'
import { Box, Frame, Layers, Sparkles, Square, Sun } from 'lucide-react'
import {
  HEADING_MARK,
  ORNAMENT_BOUNDS,
  SHADOW_BOUNDS,
  SHAPE_BOUNDS,
  lookOptions,
  lookSlots,
  standardLook,
  type LookShadow,
  type LookShape
} from '@shared/themeLook'
import { BrowsePick, Input, OptionTile, Popover, ScrubNumber, StageChip, StageChips } from '../../ui'
import { cn } from '../../../lib/cn'
import { InspectorSection, PropRow } from './InspectorSection'
import { PanelFrameSection, TexturesSection } from './PicturesPage'
import { RangeTune } from './RangeTune'
import { matchesSectionQuery } from './searchIndex'
import { withKey, type SectionProps } from './edit'

type ChromeSubTab = 'shape' | 'frame' | 'overlays'
type PlainShape = Exclude<keyof LookShape, 'shadow'>

const SLOT_TITLES = new Map([
  ['frame', 'Panel edges'],
  ['active', 'Active tab'],
  ['hover', 'Card hover'],
  ['heading', 'Document headings']
])

const CORNERS: { key: PlainShape; label: string; hint: string; step: number; unit: string }[] = [
  { key: 'notch', label: 'Cut', hint: 'Cut corner on panels and cards when frame is notched.', step: 1, unit: 'px' },
  { key: 'notchSm', label: 'Small', hint: 'Cut corner on chips and tiles.', step: 1, unit: 'px' },
  { key: 'radiusPanel', label: 'Panel', hint: 'Border radius on panels.', step: 1, unit: 'px' },
  { key: 'radiusControl', label: 'Ctrl', hint: 'Border radius on buttons and fields.', step: 1, unit: 'px' }
]

const SURFACE: { key: PlainShape; label: string; hint: string; step: number; unit?: string }[] = [
  { key: 'solidity', label: 'Solid', hint: 'Pushes translucent panels toward solid (0 = default, 1 = solid).', step: 0.05 },
  { key: 'blur', label: 'Blur', hint: 'Backdrop frosting behind panels and overlays. 0 disables it.', step: 1, unit: 'px' },
  { key: 'glow', label: 'Glow', hint: 'Strength of glows around accents and active states.', step: 0.05 }
]

const SHADOW: { key: keyof LookShadow; label: string; step: number; unit?: string }[] = [
  { key: 'y', label: 'Drop', step: 1, unit: 'px' },
  { key: 'blur', label: 'Soft', step: 1, unit: 'px' },
  { key: 'inset', label: 'Inner', step: 1, unit: 'px' },
  { key: 'strength', label: 'Alpha', step: 0.05 }
]

export function ChromePage(props: SectionProps) {
  const { draft, set, defaults, readOnly = false, query } = props
  const [subTab, setSubTab] = useState<ChromeSubTab>('shape')

  const shape = draft.shape
  const baseShape = defaults.shape ?? {}
  const o = draft.ornament

  const plain = (key: PlainShape, v: number | undefined) => !readOnly && set({ shape: withKey(shape, key, v) })
  const shadow = (key: keyof LookShadow, value: number | undefined) => {
    if (readOnly) return
    const from = shape.shadow ?? baseShape.shadow
    set({ shape: { ...shape, shadow: value === undefined || !from ? undefined : { ...from, [key]: value } } })
  }

  const matchesShape = matchesSectionQuery(query, 'corners notch cut radius panel control blur frost solid solidity glow shadow drop soft inner inset styles edges active tab card hover document headings')
  const matchesFrame = matchesSectionQuery(query, 'panel frame 9-slice border image slice width outset textures divider ground surface tile pattern')
  const matchesOverlays = matchesSectionQuery(query, 'marks overlays heading mark scanlines crt vignette motion animation decoding text scramble glitch flicker')

  const activeSubTab: ChromeSubTab =
    query && matchesFrame && !matchesShape && !matchesOverlays
      ? 'frame'
      : query && matchesOverlays && !matchesShape && !matchesFrame
        ? 'overlays'
        : query && matchesShape && !matchesFrame && !matchesOverlays
          ? 'shape'
          : subTab

  const headingMark = o.headingMark ?? defaults.ornament?.headingMark ?? ''
  const cornersChanged = CORNERS.some((r) => shape[r.key] !== undefined)
  const surfaceChanged = SURFACE.some((r) => shape[r.key] !== undefined)
  const shadowChanged = SHADOW.some((r) => shape.shadow?.[r.key] !== undefined)

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {/* Focused Chrome sub-tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-line/25 pb-2">
        {(
          [
            { id: 'shape', label: 'Shape & Style', icon: <Square className="h-3 w-3" /> },
            { id: 'frame', label: 'Frame & Textures', icon: <Frame className="h-3 w-3" /> },
            { id: 'overlays', label: 'Overlays & Motion', icon: <Sparkles className="h-3 w-3" /> }
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 border px-2.5 font-label text-[10.5px] caps-12 transition-colors cursor-pointer',
              activeSubTab === t.id
                ? 'border-accent bg-accent/15 text-accent'
                : 'border-line/40 tone-panel-40 text-dim hover:border-line hover:text-ink'
            )}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {activeSubTab === 'shape' && (
        <div className="flex min-w-0 flex-col gap-3">
          {/* Interactive Live Panel Specimen with StageChips docked RIGHT ON the preview */}
          <div className="panel-box notch shadow-panel flex flex-col gap-3 border border-line/60 p-3 backdrop-blur-[var(--panel-blur)]">
            <div className="flex items-center justify-between gap-2 border-b border-line/30 pb-2">
              <span className="type-title truncate text-ink">
                {headingMark && <span className="mr-1.5 text-accent">{headingMark}</span>}
                Live panel specimen
              </span>
              <div className="flex items-center gap-1">
                <span className="notch-sm border border-accent bg-accent/15 px-2 py-0.5 font-label text-[10px] caps text-accent">Active</span>
                <span className="notch-sm border border-line/40 px-2 py-0.5 font-label text-[10px] caps text-dim">Tab</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Docked StageChips right inside the specimen */}
              <StageChips className="justify-start">
                <Popover
                  title="Corners & notch"
                  align="start"
                  disabled={readOnly}
                  trigger={
                    <StageChip
                      icon={<Box />}
                      label={`Corners ${shape.notch ?? baseShape.notch ?? 0}px / ${shape.radiusPanel ?? baseShape.radiusPanel ?? 0}px`}
                      on={cornersChanged}
                      disabled={readOnly}
                    />
                  }
                >
                  {() => (
                    <div className="grid w-72 max-w-[90vw] grid-cols-2 gap-1.5 p-2.5">
                      {CORNERS.map((r) => (
                        <ScrubNumber
                          key={r.key}
                          label={r.label}
                          title={r.hint}
                          unit={r.unit}
                          value={shape[r.key] ?? baseShape[r.key] ?? SHAPE_BOUNDS[r.key].min}
                          min={SHAPE_BOUNDS[r.key].min}
                          max={SHAPE_BOUNDS[r.key].max}
                          step={r.step}
                          defaultValue={baseShape[r.key]}
                          onChange={(v) => plain(r.key, v === baseShape[r.key] ? undefined : v)}
                        />
                      ))}
                    </div>
                  )}
                </Popover>

                <Popover
                  title="Blur, solidity & glow"
                  align="start"
                  disabled={readOnly}
                  trigger={
                    <StageChip
                      icon={<Sun />}
                      label={`Blur ${shape.blur ?? baseShape.blur ?? 0}px · Solid ${(shape.solidity ?? baseShape.solidity ?? 0).toFixed(2)}`}
                      on={surfaceChanged}
                      disabled={readOnly}
                    />
                  }
                >
                  {() => (
                    <div className="flex w-72 max-w-[90vw] flex-col gap-1.5 p-2.5">
                      {SURFACE.map((r) => (
                        <ScrubNumber
                          key={r.key}
                          label={r.label}
                          title={r.hint}
                          unit={r.unit}
                          value={shape[r.key] ?? baseShape[r.key] ?? SHAPE_BOUNDS[r.key].min}
                          min={SHAPE_BOUNDS[r.key].min}
                          max={SHAPE_BOUNDS[r.key].max}
                          step={r.step}
                          defaultValue={baseShape[r.key]}
                          onChange={(v) => plain(r.key, v === baseShape[r.key] ? undefined : v)}
                        />
                      ))}
                    </div>
                  )}
                </Popover>

                <Popover
                  title="Panel shadow"
                  align="start"
                  disabled={readOnly}
                  trigger={
                    <StageChip
                      icon={<Layers />}
                      label={`Shadow ${shape.shadow?.blur ?? baseShape.shadow?.blur ?? 0}px`}
                      on={shadowChanged}
                      disabled={readOnly}
                    />
                  }
                >
                  {() => (
                    <div className="grid w-72 max-w-[90vw] grid-cols-2 gap-1.5 p-2.5">
                      {SHADOW.map((r) => (
                        <ScrubNumber
                          key={r.key}
                          label={r.label}
                          unit={r.unit}
                          value={shape.shadow?.[r.key] ?? baseShape.shadow?.[r.key] ?? SHADOW_BOUNDS[r.key].min}
                          min={SHADOW_BOUNDS[r.key].min}
                          max={SHADOW_BOUNDS[r.key].max}
                          step={r.step}
                          defaultValue={baseShape.shadow?.[r.key]}
                          onChange={(v) => shadow(r.key, v === baseShape.shadow?.[r.key] ? undefined : v)}
                        />
                      ))}
                    </div>
                  )}
                </Popover>
              </StageChips>

              <span className="notch-sm shadow-glow border border-accent/70 bg-accent px-2.5 py-0.5 font-label text-[10px] caps text-on-accent">
                Action
              </span>
            </div>
          </div>

          {/* Component styles */}
          <InspectorSection title="Component styles" hint="Visual treatment for frames, active tabs, hovers and headings.">
            <div className="grid grid-cols-1 gap-x-4 gap-y-1.5 @xl:grid-cols-2">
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
                    onReset={() => !readOnly && set({ options: withKey(draft.options, slot, null) })}
                  >
                    <div className="w-full min-w-0">
                      <BrowsePick
                        value={chosen}
                        placeholder="Choose style"
                        disabled={readOnly}
                        clearable={false}
                        searchable={false}
                        options={opts.map((opt) => ({
                          value: opt.id,
                          label: opt.name,
                          group: 'Style',
                          note: opt.description
                        }))}
                        onChange={(id) => {
                          if (!id || readOnly) return
                          const picked = opts.find((opt) => opt.id === id)
                          set({ options: withKey(draft.options, slot, picked?.standard ? null : id) })
                        }}
                      />
                    </div>
                  </PropRow>
                )
              })}
            </div>
          </InspectorSection>
        </div>
      )}

      {activeSubTab === 'frame' && (
        <div className="flex min-w-0 flex-col gap-3">
          <PanelFrameSection {...props} />
          <TexturesSection {...props} />
        </div>
      )}

      {activeSubTab === 'overlays' && (
        <div className="flex min-w-0 flex-col gap-3">
          <InspectorSection title="Marks & overlays">
            <PropRow
              label="Heading mark"
              hint="Up to four characters before document headings."
              changed={o.headingMark !== undefined}
              onReset={() => !readOnly && set({ ornament: { ...o, headingMark: undefined } })}
            >
              <Input
                value={o.headingMark ?? ''}
                disabled={readOnly}
                placeholder={defaults.ornament?.headingMark}
                maxLength={4}
                onChange={(e) => !readOnly && HEADING_MARK.test(e.target.value) && set({ ornament: { ...o, headingMark: e.target.value } })}
                className="h-7 w-24 font-mono text-[12px]"
              />
            </PropRow>
            <RangeTune
              label="Scanlines"
              hint="Fine lines over records and screens."
              value={o.scanlines}
              fallback={defaults.ornament?.scanlines}
              bounds={ORNAMENT_BOUNDS.scanlines}
              step={0.05}
              onChange={(scanlines) => !readOnly && set({ ornament: { ...o, scanlines } })}
            />
            <RangeTune
              label="Vignette"
              hint="Darkened edges on full-window screens."
              value={o.vignette}
              fallback={defaults.ornament?.vignette}
              bounds={ORNAMENT_BOUNDS.vignette}
              step={0.05}
              onChange={(vignette) => !readOnly && set({ ornament: { ...o, vignette } })}
            />
          </InspectorSection>

          <InspectorSection title="Motion">
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <div data-setting="Decoding text" data-changed={!draft.motion.decode}>
                <OptionTile
                  icon={<Sparkles className="h-3.5 w-3.5" />}
                  title="Decoding text"
                  hint="Titles scramble into place."
                  checked={draft.motion.decode}
                  disabled={readOnly}
                  onChange={(decode) => !readOnly && set({ motion: { ...draft.motion, decode } })}
                />
              </div>
              <div data-setting="Glitch effects" data-changed={!draft.motion.glitch}>
                <OptionTile
                  icon={<Sparkles className="h-3.5 w-3.5" />}
                  title="Glitch effects"
                  hint="Flickers on reveals and errors."
                  checked={draft.motion.glitch}
                  disabled={readOnly}
                  onChange={(glitch) => !readOnly && set({ motion: { ...draft.motion, glitch } })}
                />
              </div>
            </div>
          </InspectorSection>
        </div>
      )}
    </div>
  )
}
