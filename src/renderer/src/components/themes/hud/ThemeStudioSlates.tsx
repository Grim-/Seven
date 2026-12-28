import { useEffect, useMemo, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Code2,
  Eye,
  EyeOff,
  Frame,
  Maximize2,
  RotateCcw,
  Sparkles,
  Zap
} from 'lucide-react'
import {
  COLOUR_NAMES,
  FONT_NAMES,
  FRAME_BOUNDS,
  HEADING_MARK,
  LETTERING_BOUNDS,
  NUMERAL_NAMES,
  ORNAMENT_BOUNDS,
  SCHEME_NAMES,
  SHADOW_BOUNDS,
  SHAPE_BOUNDS,
  TYPE_NAMES,
  lookOptions,
  lookSlots,
  skinSurfaceDef,
  skinSurfaces,
  standardLook,
  type LookShadow,
  type LookShape,
  type SkinColour,
  type SkinTint,
  type SurfaceStyle
} from '@shared/themeLook'
import { BrowsePick, Button, Fold, HexColor, Input, OptionTile, ScrubNumber, Segmented, StatusBadge, Textarea, Toggle, type BrowseOption } from '../../ui'
import { PictureField } from '../../pictures/PictureField'
import { useRoleColours } from '../../../lib/skins/useRoleColours'
import { cssProblem, cssToStyle, readProps, sides, styleToCss, writeProps } from '../../../lib/skins/surfaceCss'
import { contrastRatio } from '../../../lib/cssColors'
import { useThemes } from '../../../store/themes'
import { useThemeStudioHud } from '../../../store/themeStudioHud'
import { cn } from '../../../lib/cn'
import { BoxSides } from '../editor/BoxSides'
import { DecorPlacement } from '../editor/DecorPlacement'
import { BORDER_PLACEMENTS, detectBorderPlacement, outsetForPlacement } from '../editor/EdgeTiling'
import { RangeTune } from '../editor/RangeTune'
import { SidesField, type Sides } from '../editor/SidesField'
import { SliceView } from '../editor/SliceView'
import { SwatchChip, TintPairChip } from '../editor/SwatchChip'
import { FontRoleSpecimen, TextColorSpecimen, TypeRoleSpecimen } from '../editor/TextSpecimen'
import { SceneryPage } from '../editor/SceneryPage'
import { SoundPage } from '../editor/SoundPage'
import { assetIn, assetValue } from '../editor/cssAsset'
import { withKey, type SectionProps } from '../editor/edit'

const EMPTY_STYLE: SurfaceStyle = {}
const ZERO_SIDES: Sides = [0, 0, 0, 0]
const COLOUR_LABEL = new Map(COLOUR_NAMES.map((c) => [c.id, c.label]))
const TYPE_LABEL = new Map(TYPE_NAMES.map((t) => [t.id, t.label]))
const TEXT_COLOUR_IDS = new Set<SkinColour>(['ink', 'dim', 'faint', 'on-accent'])

const SURFACE_SWATCHES: SkinColour[] = ['bg', 'sidebar', 'panel', 'surface', 'card', 'card-hover', 'well', 'line', 'line-strong', 'line-hover', 'shade', 'scrim']
const ACCENT_SWATCHES: SkinColour[] = ['accent', 'accent-soft', 'accent-dark', 'secondary', 'secondary-ink', 'alert', 'warn', 'ok']

const TINT_SPECS: { label: string; fill: SkinTint; ink?: SkinTint }[] = [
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

const BORDER_PROPS = ['border-image-source', 'border-image-slice', 'border-image-width', 'border-image-outset', 'border-image-repeat'] as const
const REPEAT_OPTIONS = [
  { value: 'stretch', label: 'Stretch' },
  { value: 'repeat', label: 'Repeat' },
  { value: 'round', label: 'Round' },
  { value: 'space', label: 'Space' }
] as const
type RepeatMode = (typeof REPEAT_OPTIONS)[number]['value']

const SLOT_TITLES = new Map([
  ['frame', 'Panel edges'],
  ['active', 'Active tab'],
  ['hover', 'Card hover'],
  ['heading', 'Headings']
])

type PlainShape = Exclude<keyof LookShape, 'shadow'>

const CORNERS: { key: PlainShape; label: string; unit: string; step: number }[] = [
  { key: 'notch', label: 'Cut', unit: 'px', step: 1 },
  { key: 'notchSm', label: 'Small', unit: 'px', step: 1 },
  { key: 'radiusPanel', label: 'Panel', unit: 'px', step: 1 },
  { key: 'radiusControl', label: 'Ctrl', unit: 'px', step: 1 }
]

const SURFACE_NUMS: { key: PlainShape; label: string; unit?: string; step: number }[] = [
  { key: 'blur', label: 'Blur', unit: 'px', step: 1 },
  { key: 'solidity', label: 'Solid', step: 0.05 },
  { key: 'glow', label: 'Glow', step: 0.05 }
]

const SHADOW_NUMS: { key: keyof LookShadow; label: string; unit?: string; step: number }[] = [
  { key: 'y', label: 'Drop', unit: 'px', step: 1 },
  { key: 'blur', label: 'Soft', unit: 'px', step: 1 },
  { key: 'inset', label: 'Inner', unit: 'px', step: 1 },
  { key: 'strength', label: 'Alpha', step: 0.05 }
]

const px = (s: Sides) => s.map((v) => `${v}px`).join(' ')
const sideShort = (s: Sides) => (s.every((v) => v === s[0]) ? `${s[0]}px` : `${s[0]}/${s[1]}/${s[2]}/${s[3]}`)

/** 1. ELEMENT INSPECTOR SLATE — minimalist visual tokens, sliders hidden until clicked */
export function ElementSlate({ draft, set, readOnly = false }: SectionProps) {
  const selectedSurface = useThemeStudioHud((s) => s.selectedSurface)
  const selectSurface = useThemeStudioHud((s) => s.selectSurface)
  const openFrameFor = useThemeStudioHud((s) => s.openFrameFor)
  const toggleSlate = useThemeStudioHud((s) => s.toggleSlate)
  const lockPreview = useThemes((s) => s.lockPreview)

  const [openDrawer, setOpenDrawer] = useState<'spacing' | 'decors' | 'css' | null>(null)

  const styled = draft.surfaces ?? EMPTY_STYLE
  const style = styled[selectedSurface] ?? EMPTY_STYLE
  const [cssText, setCssText] = useState(() => styleToCss(style))
  useEffect(() => setCssText(styleToCss(styled[selectedSurface] ?? EMPTY_STYLE)), [selectedSurface, styled])

  const saveStyle = (next: SurfaceStyle) => {
    if (readOnly) return
    set({ surfaces: withKey(styled, selectedSurface, Object.keys(next).length ? next : null) as Record<string, SurfaceStyle> })
  }
  const fromControls = (next: SurfaceStyle) => {
    saveStyle(next)
    setCssText(styleToCss(next))
  }
  const fromCss = (next: string) => {
    setCssText(next)
    const parsed = cssToStyle(next)
    if (parsed) saveStyle(parsed)
  }

  const roles = useRoleColours()
  const surfaces = skinSurfaces()
  const def = skinSurfaceDef(selectedSurface)
  const hasStyle = Object.keys(style).length > 0
  const problem = cssText.trim() ? cssProblem(cssText) : null
  const edgeSource = assetIn(readProps(style, '', ['border-image-source'])['border-image-source'])

  const surfaceOptions = useMemo<BrowseOption[]>(
    () =>
      surfaces.map((s) => ({
        value: s.id,
        label: s.label,
        group: s.group,
        note: styled[s.id] ? 'styled' : undefined,
        leading: styled[s.id] ? <span className="h-2 w-2 shrink-0 bg-accent" /> : <span className="h-2 w-2 shrink-0 border border-line/50" />
      })),
    [surfaces, styled]
  )

  const contrast = useMemo(() => {
    if (!def?.contrastPair) return null
    const [bgRole, fgRole] = def.contrastPair
    return contrastRatio(roles.colours[bgRole], roles.colours[fgRole], roles.colours.bg)
  }, [def?.contrastPair, roles.colours])

  const surfaceColours = (def?.colours ?? []).filter((id) => !TEXT_COLOUR_IDS.has(id))
  const textColours = (def?.colours ?? []).filter((id) => TEXT_COLOUR_IDS.has(id))
  const setColour = (id: SkinColour, v: string | null) => !readOnly && set({ colours: withKey(draft.colours, id, v) })

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
      {/* Surface selector + WCAG + Reset */}
      <div className="flex items-center gap-1.5">
        <div className="min-w-0 flex-1">
          <BrowsePick
            value={selectedSurface}
            options={surfaceOptions}
            placeholder="Pick surface"
            clearable={false}
            showGroup
            onChange={(id) => id && selectSurface(id, false)}
          />
        </div>
        {contrast !== null && (
          <StatusBadge tone={contrast >= 4.5 ? 'ok' : contrast >= 3 ? 'warn' : 'error'}>{contrast}:1</StatusBadge>
        )}
        {hasStyle && !readOnly && (
          <Button size="sm" variant="ghost" icon={<RotateCcw />} title="Reset this surface" onClick={() => fromControls(EMPTY_STYLE)} />
        )}
      </div>

      {(selectedSurface === 'lock-screen' || selectedSurface === 'lock-card') && (
        <Button
          size="sm"
          variant={lockPreview ? 'primary' : 'secondary'}
          icon={lockPreview ? <EyeOff /> : <Eye />}
          onClick={() => useThemes.setState({ lockPreview: !lockPreview })}
        >
          {lockPreview ? 'Hide lock preview' : 'Preview lock screen'}
        </Button>
      )}

      {/* Linked Global Colours */}
      {surfaceColours.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="font-label text-[9.5px] caps-12 text-faint">Colours</span>
            <span className="font-label text-[9px] caps text-faint">Global</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {surfaceColours.map((id) => (
              <SwatchChip
                key={id}
                label={COLOUR_LABEL.get(id) ?? id}
                value={draft.colours[id] ?? null}
                fallback={roles.colours[id]}
                onChange={(v) => setColour(id, v)}
                disabled={readOnly}
              />
            ))}
          </div>
        </div>
      )}

      {/* Live Text Words on this surface */}
      {(textColours.length > 0 || (def?.textRoles?.length ?? 0) > 0) && (
        <div className="flex flex-col gap-1.5">
          <span className="font-label text-[9.5px] caps-12 text-faint">Text on this surface</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {textColours.map((id) => (
              <TextColorSpecimen
                key={id}
                label={COLOUR_LABEL.get(id) ?? id}
                value={draft.colours[id] ?? null}
                fallback={roles.colours[id]}
                background={id === 'on-accent' ? roles.colours.accent : roles.colours.panel}
                onChange={(v) => setColour(id, v)}
                disabled={readOnly}
              />
            ))}
            {def?.textRoles?.map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => toggleSlate('type', true)}
                className="border border-line/40 tone-panel-40 px-2 py-1 hover:border-accent cursor-pointer"
                title="Open Typography slate"
              >
                <span className={`type-${role} text-ink`}>{TYPE_LABEL.get(role) ?? role}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Minimalist Override Action Pills — click only what you want to reveal */}
      <div className="flex flex-col gap-1.5">
        <span className="font-label text-[9.5px] caps-12 text-faint">Surface overrides</span>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => openFrameFor('surface')}
            className={cn(
              'flex h-8 items-center justify-between border px-2 font-ui text-[11px] transition-colors cursor-pointer',
              edgeSource ? 'border-accent/70 tone-well-60 text-ink' : 'border-line/40 tone-panel-40 text-dim hover:border-line hover:text-ink'
            )}
          >
            <span className="inline-flex items-center gap-1.5"><Frame className="h-3 w-3" />Edge frame</span>
            <span className="font-data text-[10px] text-accent">{edgeSource ? 'Set' : '—'}</span>
          </button>

          <button
            type="button"
            onClick={() => setOpenDrawer((d) => (d === 'spacing' ? null : 'spacing'))}
            className={cn(
              'flex h-8 items-center justify-between border px-2 font-ui text-[11px] transition-colors cursor-pointer',
              openDrawer === 'spacing' ? 'border-accent bg-accent/15 text-accent' : 'border-line/40 tone-panel-40 text-dim hover:border-line hover:text-ink'
            )}
          >
            <span className="inline-flex items-center gap-1.5"><Maximize2 className="h-3 w-3" />Spacing</span>
            {openDrawer === 'spacing' ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
          </button>

          <button
            type="button"
            onClick={() => setOpenDrawer((d) => (d === 'decors' ? null : 'decors'))}
            className={cn(
              'flex h-8 items-center justify-between border px-2 font-ui text-[11px] transition-colors cursor-pointer',
              openDrawer === 'decors' ? 'border-accent bg-accent/15 text-accent' : 'border-line/40 tone-panel-40 text-dim hover:border-line hover:text-ink'
            )}
          >
            <span className="inline-flex items-center gap-1.5"><Sparkles className="h-3 w-3" />Decors</span>
            {openDrawer === 'decors' ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
          </button>

          <button
            type="button"
            onClick={() => setOpenDrawer((d) => (d === 'css' ? null : 'css'))}
            className={cn(
              'flex h-8 items-center justify-between border px-2 font-ui text-[11px] transition-colors cursor-pointer',
              openDrawer === 'css' ? 'border-accent bg-accent/15 text-accent' : 'border-line/40 tone-panel-40 text-dim hover:border-line hover:text-ink'
            )}
          >
            <span className="inline-flex items-center gap-1.5"><Code2 className="h-3 w-3" />CSS</span>
            <span className="font-data text-[10px] text-accent">{hasStyle ? '•' : ''}</span>
          </button>
        </div>
      </div>

      {openDrawer === 'spacing' && (
        <div className="flex flex-col gap-1.5 border-t border-line/30 pt-2.5">
          <BoxSides style={style} onChange={fromControls} prop="padding" label="Padding" hint="Space inside this element, in px." />
          <BoxSides style={style} onChange={fromControls} prop="margin" label="Margin" hint="Space around this element, in px." />
        </div>
      )}

      {openDrawer === 'decors' && (
        <div className="flex flex-col gap-2 border-t border-line/30 pt-2.5">
          <DecorPlacement style={style} onChange={fromControls} part="::before" label="Decor 1" surface={selectedSurface} disabled={readOnly} />
          <DecorPlacement style={style} onChange={fromControls} part="::after" label="Decor 2" surface={selectedSurface} disabled={readOnly} />
        </div>
      )}

      {openDrawer === 'css' && (
        <div className="flex flex-col gap-1.5 border-t border-line/30 pt-2.5">
          <Textarea
            mono
            rows={6}
            disabled={readOnly}
            value={cssText}
            onChange={(e) => fromCss(e.target.value)}
            placeholder={'padding: 12px;\n&::before { content: ""; }'}
          />
          {problem && <span className="text-[11px] text-alert">{problem}</span>}
        </div>
      )}
    </div>
  )
}

/** 2. DEDICATED 9-SLICE FRAME SLATE — pure unobstructed image + clean collapsible footer */
export function FrameSlate({ draft, set, readOnly = false }: SectionProps) {
  const frameScope = useThemeStudioHud((s) => s.frameScope)
  const setFrameScope = useThemeStudioHud((s) => s.setFrameScope)
  const selectedSurface = useThemeStudioHud((s) => s.selectedSurface)
  const [showNumbers, setShowNumbers] = useState(false)

  const surfaceDef = skinSurfaceDef(selectedSurface)
  const styled = draft.surfaces ?? EMPTY_STYLE
  const style = styled[selectedSurface] ?? EMPTY_STYLE
  const edgeNow = readProps(style, '', BORDER_PROPS)

  const isGlobal = frameScope === 'global'
  const globalFrame = draft.images.frame
  const edgeSource = assetIn(edgeNow['border-image-source'])
  const edgeFill = /\bfill\b/.test(edgeNow['border-image-slice'])
  const edgeSlice = sides(edgeNow['border-image-slice'], 30)
  const edgeWidth = sides(edgeNow['border-image-width'], 12)
  const edgeOutset = sides(edgeNow['border-image-outset'], 0)
  const [across = 'stretch', down = across] = edgeNow['border-image-repeat'].split(/\s+/).filter(Boolean) as RepeatMode[]

  const assetId = isGlobal ? (globalFrame?.image ?? null) : (edgeSource ?? null)
  const slice = isGlobal ? (globalFrame?.slice ?? [30, 30, 30, 30] as Sides) : edgeSlice
  const width = isGlobal ? (globalFrame?.width ?? [12, 12, 12, 12] as Sides) : edgeWidth
  const outset = isGlobal ? (globalFrame?.outset ?? ZERO_SIDES) : edgeOutset
  const placement = detectBorderPlacement(width, outset)
  const placementLabel = BORDER_PLACEMENTS.find((p) => p.value === placement)?.label ?? placement

  const writeGlobal = (patch: Partial<{ image: string | null; slice: Sides; width: Sides; outset: Sides }>) => {
    if (readOnly) return
    const nextImg = patch.image !== undefined ? patch.image : (globalFrame?.image ?? null)
    set({
      images: {
        ...draft.images,
        frame: nextImg
          ? {
              image: nextImg,
              slice: patch.slice ?? globalFrame?.slice ?? [30, 30, 30, 30],
              width: patch.width ?? globalFrame?.width ?? [12, 12, 12, 12],
              outset: patch.outset ?? globalFrame?.outset ?? [6, 6, 6, 6]
            }
          : undefined
      }
    })
  }

  const writeEdge = (patch: Partial<{ source: string | null; slice: Sides; width: Sides; outset: Sides; fill: boolean; across: RepeatMode; down: RepeatMode }>) => {
    if (readOnly) return
    const v = {
      source: patch.source !== undefined ? patch.source : (edgeSource ?? null),
      slice: patch.slice ?? edgeSlice,
      width: patch.width ?? edgeWidth,
      outset: patch.outset ?? edgeOutset,
      fill: patch.fill ?? edgeFill,
      across: patch.across ?? across,
      down: patch.down ?? down
    }
    const nextStyle = writeProps(style, '', {
      'border-image-source': v.source ? assetValue(v.source) : null,
      'border-image-slice': v.source ? `${v.slice.join(' ')}${v.fill ? ' fill' : ''}` : null,
      'border-image-width': v.source ? px(v.width) : null,
      'border-image-outset': v.source ? px(v.outset) : null,
      'border-image-repeat': v.source ? `${v.across} ${v.down}` : null
    })
    set({ surfaces: withKey(styled, selectedSurface, Object.keys(nextStyle).length ? nextStyle : null) as Record<string, SurfaceStyle> })
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {/* Scope switch: Global Panel Frame vs Selected Surface Edge */}
      <div className="flex items-center justify-between gap-2 border-b border-line/30 px-3 py-2">
        <Segmented
          value={frameScope}
          options={[
            { value: 'global', label: 'Global panel' },
            { value: 'surface', label: surfaceDef?.label ?? selectedSurface }
          ]}
          onChange={setFrameScope}
        />
      </div>

      {/* Pure unobstructed 9-slice image stage */}
      <div className="flex items-center justify-center p-3">
        {assetId ? (
          <SliceView
            asset={assetId}
            slice={slice}
            disabled={readOnly}
            showReadouts
            className="max-w-64"
            onChange={(s) => (isGlobal ? writeGlobal({ slice: s }) : writeEdge({ slice: s }))}
          />
        ) : (
          <div className="flex w-full flex-col items-center justify-center gap-2 border border-dashed border-line/50 tone-panel-40 p-6">
            <span className="font-ui text-[11px] text-dim">No 9-slice image set</span>
            <PictureField
              compact
              label="Pick frame image"
              disabled={readOnly}
              value={null}
              options={{ what: isGlobal ? 'a frame picture' : 'an edge picture' }}
              onChange={(id) => (isGlobal ? writeGlobal({ image: id }) : writeEdge({ source: id, outset: id ? outsetForPlacement(width, 'centered') : outset }))}
            />
          </div>
        )}
      </div>

      {/* Clean minimal footer — numbers hidden until clicked */}
      {assetId && (
        <div className="flex flex-col gap-2 border-t border-line/30 p-3">
          <div className="flex items-center justify-between gap-2">
            <PictureField
              compact
              label="Frame"
              disabled={readOnly}
              value={assetId}
              options={{ what: isGlobal ? 'a frame picture' : 'an edge picture' }}
              onChange={(id) => (isGlobal ? writeGlobal({ image: id }) : writeEdge({ source: id }))}
            />
            <button
              type="button"
              onClick={() => setShowNumbers((v) => !v)}
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-1 border px-2 font-data text-[10.5px] transition-colors cursor-pointer',
                showNumbers ? 'border-accent bg-accent/15 text-accent' : 'border-line/50 tone-panel-40 text-dim hover:border-line hover:text-ink'
              )}
            >
              <span>{placementLabel} · {sideShort(width)}</span>
              {showNumbers ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            </button>
          </div>

          {showNumbers && (
            <div className="flex flex-col gap-2 border-t border-line/25 pt-2">
              <div className="flex flex-col gap-1">
                <span className="font-label text-[9.5px] caps-12 text-faint">Placement</span>
                <Segmented
                  value={placement}
                  options={BORDER_PLACEMENTS}
                  onChange={(p) =>
                    isGlobal
                      ? writeGlobal({ outset: outsetForPlacement(width, p) })
                      : writeEdge({ outset: outsetForPlacement(width, p) })
                  }
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-label text-[9.5px] caps-12 text-faint">Corner slice (px)</span>
                <SidesField
                  value={slice}
                  min={0}
                  max={FRAME_BOUNDS.slice.max}
                  onChange={(s) => (isGlobal ? writeGlobal({ slice: s }) : writeEdge({ slice: s }))}
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-label text-[9.5px] caps-12 text-faint">Border width (px)</span>
                <SidesField
                  value={width}
                  min={0}
                  max={FRAME_BOUNDS.width.max}
                  onChange={(w) => (isGlobal ? writeGlobal({ width: w }) : writeEdge({ width: w }))}
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-label text-[9.5px] caps-12 text-faint">Border outset (px)</span>
                <SidesField
                  value={outset}
                  min={0}
                  max={FRAME_BOUNDS.width.max}
                  onChange={(o) => (isGlobal ? writeGlobal({ outset: o }) : writeEdge({ outset: o }))}
                />
              </div>
              {!isGlobal && (
                <>
                  <div className="flex flex-col gap-1">
                    <span className="font-label text-[9.5px] caps-12 text-faint">Repeat horizontal</span>
                    <Segmented value={across} options={[...REPEAT_OPTIONS]} onChange={(r) => writeEdge({ across: r })} />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="font-label text-[9.5px] caps-12 text-faint">Repeat vertical</span>
                    <Segmented value={down} options={[...REPEAT_OPTIONS]} onChange={(r) => writeEdge({ down: r })} />
                  </div>
                  <div className="flex items-center justify-between pt-0.5">
                    <span className="font-ui text-[11px] text-dim">Fill center</span>
                    <Toggle checked={edgeFill} disabled={readOnly} onChange={(f) => writeEdge({ fill: f })} />
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** 3. COLOURS SLATE — compact visual swatches, zero greybox wireframes */
export function ColoursSlate({ draft, set, readOnly = false }: SectionProps) {
  const roles = useRoleColours()
  const colour = (id: SkinColour, v: string | null) => !readOnly && set({ colours: withKey(draft.colours, id, v) })
  const tint = (id: SkinTint, v: string | null) => !readOnly && set({ tints: withKey(draft.tints, id, v) })

  const swatchTile = (id: SkinColour) => {
    const label = COLOUR_LABEL.get(id) ?? id
    const val = draft.colours[id] ?? null
    const changed = val !== null
    return (
      <HexColor
        key={id}
        value={val}
        placeholder={roles.colours[id]}
        alpha
        disabled={readOnly}
        title={label}
        changed={changed}
        onReset={() => colour(id, null)}
        onChange={(v) => colour(id, v)}
        rootClassName="w-full"
        triggerClassName="w-full"
        trigger={({ hex, changed: isChanged }) => (
          <div
            data-setting={label}
            data-changed={isChanged}
            className={cn(
              'flex w-full flex-col items-center gap-1 border p-1.5 transition-colors',
              isChanged ? 'border-accent tone-well-60' : 'border-line/40 tone-panel-40 hover:border-line',
              !readOnly && 'cursor-pointer'
            )}
          >
            <span className="h-5 w-full border border-line/50" style={{ background: hex }} />
            <span className="w-full truncate text-center font-ui text-[10px] text-ink/90">{label}</span>
          </div>
        )}
      />
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-label text-[9.5px] caps-12 text-faint">Scheme</span>
        <Segmented
          value={draft.scheme ?? 'dark'}
          options={SCHEME_NAMES.map((s) => ({ value: s.id, label: s.label }))}
          onChange={(scheme) => !readOnly && set({ scheme: scheme === 'dark' ? null : scheme })}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="font-label text-[9.5px] caps-12 text-faint">Surfaces & borders</span>
        <div className="grid grid-cols-4 gap-1.5">{SURFACE_SWATCHES.map(swatchTile)}</div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="font-label text-[9.5px] caps-12 text-faint">Accents & status</span>
        <div className="grid grid-cols-4 gap-1.5">{ACCENT_SWATCHES.map(swatchTile)}</div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="font-label text-[9.5px] caps-12 text-faint">Tints</span>
        <div className="flex flex-wrap gap-1">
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
      </div>
    </div>
  )
}

/** 4. TYPOGRAPHY SLATE — live clickable specimens, sliders hidden until clicked */
export function TypeSlate(props: SectionProps) {
  const { draft, set, defaults, readOnly = false } = props
  const roles = useRoleColours()
  const colour = (id: SkinColour, v: string | null) => !readOnly && set({ colours: withKey(draft.colours, id, v) })
  const lettering = draft.lettering
  const baseLettering = defaults.lettering ?? {}
  const letteringChanged =
    lettering.capsSpacing !== undefined || lettering.sizeAdjust !== undefined || draft.numerals !== null

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
      <div className="flex flex-wrap gap-1.5">
        <TextColorSpecimen label="Text" value={draft.colours.ink ?? null} fallback={roles.colours.ink} background={roles.colours.panel} onChange={(v) => colour('ink', v)} disabled={readOnly} />
        <TextColorSpecimen label="Dim" value={draft.colours.dim ?? null} fallback={roles.colours.dim} background={roles.colours.panel} onChange={(v) => colour('dim', v)} disabled={readOnly} />
        <TextColorSpecimen label="Faint" value={draft.colours.faint ?? null} fallback={roles.colours.faint} background={roles.colours.panel} onChange={(v) => colour('faint', v)} disabled={readOnly} />
        <TextColorSpecimen label="On accent" value={draft.colours['on-accent'] ?? null} fallback={roles.colours['on-accent']} background={roles.colours.accent} onChange={(v) => colour('on-accent', v)} disabled={readOnly} />
      </div>

      <div className="flex flex-col gap-1">
        <span className="font-label text-[9.5px] caps-12 text-faint">Text styles</span>
        {TYPE_NAMES.map((t) => (
          <TypeRoleSpecimen key={t.id} role={t.id} label={t.label} {...props} disabled={readOnly} mode="expand" />
        ))}
      </div>

      <div className="flex flex-col gap-1">
        <span className="font-label text-[9.5px] caps-12 text-faint">Font families</span>
        {FONT_NAMES.map((f) => (
          <FontRoleSpecimen key={f.id} role={f.id} label={f.label} {...props} disabled={readOnly} />
        ))}
      </div>

      <Fold label="Lettering & numerals" note={letteringChanged ? 'edited' : undefined}>
        <div className="flex flex-col gap-1.5 pt-1">
          <RangeTune label="Capitals spacing" value={lettering.capsSpacing} fallback={baseLettering.capsSpacing ?? 1} bounds={LETTERING_BOUNDS.capsSpacing} step={0.05} onChange={(v) => !readOnly && set({ lettering: withKey(lettering, 'capsSpacing', v) })} />
          <RangeTune label="Size balance" value={lettering.sizeAdjust} fallback={baseLettering.sizeAdjust ?? 0.5} bounds={LETTERING_BOUNDS.sizeAdjust} step={0.01} onChange={(v) => !readOnly && set({ lettering: withKey(lettering, 'sizeAdjust', v) })} />
          <div className="flex flex-col gap-1 pt-0.5">
            <span className="font-label text-[9.5px] caps-12 text-faint">Numbers</span>
            <Segmented value={draft.numerals ?? 'normal'} options={NUMERAL_NAMES.map((n) => ({ value: n.id, label: n.label }))} onChange={(numerals) => !readOnly && set({ numerals: numerals === 'normal' ? null : numerals })} />
          </div>
        </div>
      </Fold>
    </div>
  )
}

/** 5. CHROME SLATE — minimalist click-to-reveal visual rows */
export function ChromeSlate({ draft, set, defaults, readOnly = false }: SectionProps) {
  const [openRow, setOpenRow] = useState<'corners' | 'glass' | 'styles' | 'textures' | 'overlays' | null>(null)
  const openFrameFor = useThemeStudioHud((s) => s.openFrameFor)

  const shape = draft.shape
  const base = defaults.shape ?? {}
  const o = draft.ornament
  const plain = (key: PlainShape, v: number | undefined) => !readOnly && set({ shape: withKey(shape, key, v) })
  const shadow = (key: keyof LookShadow, value: number | undefined) => {
    if (readOnly) return
    const from = shape.shadow ?? base.shadow
    set({ shape: { ...shape, shadow: value === undefined || !from ? undefined : { ...from, [key]: value } } })
  }

  const toggle = (k: NonNullable<typeof openRow>) => setOpenRow((cur) => (cur === k ? null : k))

  const rowBtn = (id: NonNullable<typeof openRow>, label: string, summary: string) => (
    <button
      type="button"
      onClick={() => toggle(id)}
      className={cn(
        'flex h-8 w-full items-center justify-between border px-2.5 font-ui text-[11.5px] transition-colors cursor-pointer',
        openRow === id ? 'border-accent bg-accent/15 text-accent' : 'border-line/40 tone-panel-40 text-ink hover:border-line'
      )}
    >
      <span>{label}</span>
      <span className="inline-flex items-center gap-1 font-data text-[10.5px] text-dim">
        {summary}
        {openRow === id ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
      </span>
    </button>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
      {/* 1. Corners & Notch */}
      <div className="flex flex-col">
        {rowBtn('corners', 'Corners & notch', `${shape.notch ?? base.notch ?? 0}px / ${shape.radiusPanel ?? base.radiusPanel ?? 0}px`)}
        {openRow === 'corners' && (
          <div className="grid grid-cols-2 gap-1.5 border-x border-b border-line/40 tone-panel-50 p-2">
            {CORNERS.map((r) => (
              <ScrubNumber key={r.key} label={r.label} unit={r.unit} value={shape[r.key] ?? base[r.key] ?? SHAPE_BOUNDS[r.key].min} min={SHAPE_BOUNDS[r.key].min} max={SHAPE_BOUNDS[r.key].max} step={r.step} defaultValue={base[r.key]} onChange={(v) => plain(r.key, v === base[r.key] ? undefined : v)} />
            ))}
          </div>
        )}
      </div>

      {/* 2. Glass & Shadow */}
      <div className="flex flex-col">
        {rowBtn('glass', 'Glass & shadow', `${shape.blur ?? base.blur ?? 0}px · ${(shape.solidity ?? base.solidity ?? 0).toFixed(2)}`)}
        {openRow === 'glass' && (
          <div className="flex flex-col gap-2 border-x border-b border-line/40 tone-panel-50 p-2">
            <div className="grid grid-cols-3 gap-1.5">
              {SURFACE_NUMS.map((r) => (
                <ScrubNumber key={r.key} label={r.label} unit={r.unit} value={shape[r.key] ?? base[r.key] ?? SHAPE_BOUNDS[r.key].min} min={SHAPE_BOUNDS[r.key].min} max={SHAPE_BOUNDS[r.key].max} step={r.step} defaultValue={base[r.key]} onChange={(v) => plain(r.key, v === base[r.key] ? undefined : v)} />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {SHADOW_NUMS.map((r) => (
                <ScrubNumber key={r.key} label={r.label} unit={r.unit} value={shape.shadow?.[r.key] ?? base.shadow?.[r.key] ?? SHADOW_BOUNDS[r.key].min} min={SHADOW_BOUNDS[r.key].min} max={SHADOW_BOUNDS[r.key].max} step={r.step} defaultValue={base.shadow?.[r.key]} onChange={(v) => shadow(r.key, v === base.shadow?.[r.key] ? undefined : v)} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 3. Component Styles */}
      <div className="flex flex-col">
        {rowBtn('styles', 'Edges, tabs & hover', draft.options.frame ?? standardLook('frame')?.name ?? 'Default')}
        {openRow === 'styles' && (
          <div className="flex flex-col gap-2 border-x border-b border-line/40 tone-panel-50 p-2">
            {lookSlots().map((slot) => {
              const opts = lookOptions(slot)
              const chosen = draft.options[slot] ?? standardLook(slot)?.id ?? ''
              return (
                <div key={slot} className="flex items-center justify-between gap-2">
                  <span className="font-ui text-[11px] text-dim">{SLOT_TITLES.get(slot) ?? slot}</span>
                  <div className="w-40">
                    <BrowsePick
                      value={chosen}
                      placeholder="Style"
                      disabled={readOnly}
                      clearable={false}
                      searchable={false}
                      options={opts.map((opt) => ({ value: opt.id, label: opt.name, group: 'Style', note: opt.description }))}
                      onChange={(id) => {
                        if (!id || readOnly) return
                        const picked = opts.find((opt) => opt.id === id)
                        set({ options: withKey(draft.options, slot, picked?.standard ? null : id) })
                      }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* 4. Panel Frame Shortcut */}
      <button
        type="button"
        onClick={() => openFrameFor('global')}
        className="flex h-8 w-full items-center justify-between border border-line/40 tone-panel-40 px-2.5 font-ui text-[11.5px] text-ink hover:border-accent cursor-pointer"
      >
        <span className="inline-flex items-center gap-1.5"><Frame className="h-3.5 w-3.5 text-accent" />9-Slice panel frame</span>
        <span className="font-data text-[10.5px] text-dim">{draft.images.frame ? 'Active ▸' : 'None ▸'}</span>
      </button>

      {/* 5. Textures & Divider */}
      <div className="flex flex-col">
        {rowBtn('textures', 'Textures & divider', `${[draft.images.ground, draft.images.surface, draft.images.divider].filter(Boolean).length} set`)}
        {openRow === 'textures' && (
          <div className="flex flex-wrap gap-1.5 border-x border-b border-line/40 tone-panel-50 p-2">
            <PictureField compact label="Ground" disabled={readOnly} value={draft.images.ground ?? null} options={{ what: 'a ground texture' }} onChange={(id) => !readOnly && set({ images: withKey(draft.images, 'ground', id ?? undefined) })} />
            <PictureField compact label="Surfaces" disabled={readOnly} value={draft.images.surface ?? null} options={{ what: 'a surface texture' }} onChange={(id) => !readOnly && set({ images: withKey(draft.images, 'surface', id ?? undefined) })} />
            <PictureField compact label="Divider" disabled={readOnly} value={draft.images.divider ?? null} options={{ what: 'a divider picture' }} onChange={(id) => !readOnly && set({ images: withKey(draft.images, 'divider', id ?? undefined) })} />
          </div>
        )}
      </div>

      {/* 6. Overlays & Motion */}
      <div className="flex flex-col">
        {rowBtn('overlays', 'Overlays & motion', `${draft.motion.decode ? 'Decode' : ''}${draft.motion.decode && draft.motion.glitch ? ' · ' : ''}${draft.motion.glitch ? 'Glitch' : ''}` || 'Off')}
        {openRow === 'overlays' && (
          <div className="flex flex-col gap-2 border-x border-b border-line/40 tone-panel-50 p-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-ui text-[11px] text-dim">Heading mark</span>
              <Input value={o.headingMark ?? ''} disabled={readOnly} placeholder={defaults.ornament?.headingMark} maxLength={4} onChange={(e) => !readOnly && HEADING_MARK.test(e.target.value) && set({ ornament: { ...o, headingMark: e.target.value } })} className="h-7 w-20 font-mono text-[11.5px]" />
            </div>
            <RangeTune label="Scanlines" value={o.scanlines} fallback={defaults.ornament?.scanlines} bounds={ORNAMENT_BOUNDS.scanlines} step={0.05} onChange={(scanlines) => !readOnly && set({ ornament: { ...o, scanlines } })} />
            <RangeTune label="Vignette" value={o.vignette} fallback={defaults.ornament?.vignette} bounds={ORNAMENT_BOUNDS.vignette} step={0.05} onChange={(vignette) => !readOnly && set({ ornament: { ...o, vignette } })} />
            <OptionTile icon={<Sparkles className="h-3.5 w-3.5" />} title="Decoding text" hint="Titles scramble into place." checked={draft.motion.decode} disabled={readOnly} onChange={(decode) => !readOnly && set({ motion: { ...draft.motion, decode } })} />
            <OptionTile icon={<Zap className="h-3.5 w-3.5" />} title="Glitch effects" hint="Flickers on reveals and errors." checked={draft.motion.glitch} disabled={readOnly} onChange={(glitch) => !readOnly && set({ motion: { ...draft.motion, glitch } })} />
          </div>
        )}
      </div>
    </div>
  )
}

/** 6. SCENE SLATE */
export function SceneSlate(props: SectionProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
      <SceneryPage {...props} />
    </div>
  )
}

/** 7. AUDIO SLATE */
export function AudioSlate(props: SectionProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
      <SoundPage {...props} />
    </div>
  )
}
