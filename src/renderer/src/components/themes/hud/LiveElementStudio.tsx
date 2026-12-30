import { useEffect, useMemo, useState } from 'react'
import {
  Code2,
  Crosshair,
  Eye,
  EyeOff,
  Frame,
  Image,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Type
} from 'lucide-react'
import {
  COLOUR_NAMES,
  TYPE_NAMES,
  skinSurfaceDef,
  skinSurfaces,
  type SkinColour,
  type SurfaceStyle
} from '@shared/themeLook'
import { contrastRatio } from '../../../lib/cssColors'
import { cssProblem, cssToStyle, readProps, sides, styleToCss, writeProps } from '../../../lib/skins/surfaceCss'
import { useRoleColours } from '../../../lib/skins/useRoleColours'
import { useThemes } from '../../../store/themes'
import { useThemeStudioSession, type ThemeLookTab } from '../../../store/themeStudioSession'
import {
  BrowsePick,
  Button,
  Fold,
  Segmented,
  ShellTabs,
  StatusBadge,
  Textarea,
  Toggle,
  type BrowseOption,
  type VectorLinkMode
} from '../../ui'
import { inferVectorLinkMode } from '../../ui/VectorField'
import { PictureField } from '../../pictures/PictureField'
import { BoxSides } from '../editor/BoxSides'
import { DecorPlacement } from '../editor/DecorPlacement'
import { BORDER_PLACEMENTS, detectBorderPlacement, outsetForPlacement } from '../editor/EdgeTiling'
import { PanelFrameEditor } from '../editor/PicturesPage'
import { SidesField, type Sides } from '../editor/SidesField'
import { SliceView } from '../editor/SliceView'
import { SurfaceCopyMenu } from '../editor/SurfaceCopyMenu'
import { SurfaceStyleControls } from '../editor/SurfaceStyleControls'
import { SwatchChip } from '../editor/SwatchChip'
import { TextColorSpecimen, TypeRoleSpecimen } from '../editor/TextSpecimen'
import { assetIn, assetValue } from '../editor/cssAsset'
import { SceneryPage } from '../editor/SceneryPage'
import { SoundPage } from '../editor/SoundPage'
import { withKey, type SectionProps } from '../editor/edit'
import { ChromeSlate, ColoursSlate, TypeSlate } from './ThemeStudioSlates'

const EMPTY: SurfaceStyle = {}
const FRAME_PROPS = ['border-image-source', 'border-image-slice', 'border-image-width', 'border-image-outset', 'border-image-repeat'] as const
const REPEATS = [
  { value: 'stretch', label: 'Stretch' },
  { value: 'repeat', label: 'Repeat' },
  { value: 'round', label: 'Round' },
  { value: 'space', label: 'Space' }
] as const
type RepeatMode = (typeof REPEATS)[number]['value']
const COLOUR_LABEL = new Map(COLOUR_NAMES.map((c) => [c.id, c.label]))
const TYPE_LABEL = new Map(TYPE_NAMES.map((t) => [t.id, t.label]))
const TEXT_COLOUR_IDS = new Set<SkinColour>(['ink', 'dim', 'faint', 'on-accent'])

type ElementTab = 'frameSpace' | 'look' | 'decors' | 'css'

/** Native snappable `ScreenSlate` #1: Element Inspector (4 focused tabs: Frame & Space, Look, Decors, CSS). */
export function ElementSlateContent() {
  const draft = useThemeStudioSession((s) => s.draft)
  const defaults = useThemeStudioSession((s) => s.defaults)
  const readOnly = useThemeStudioSession((s) => s.readOnly)
  const set = useThemeStudioSession((s) => s.set)
  const current = useThemeStudioSession((s) => s.selectedSurface)
  const selectSurface = useThemeStudioSession((s) => s.selectSurface)
  const picking = useThemeStudioSession((s) => s.picking)
  const hovered = useThemeStudioSession((s) => s.hovered)
  const startPick = useThemeStudioSession((s) => s.startPick)

  const lockPreview = useThemes((s) => s.lockPreview)
  const roles = useRoleColours()
  const [tab, setTab] = useState<ElementTab>('frameSpace')

  const styled: Record<string, SurfaceStyle> = draft?.surfaces ?? {}
  const style: SurfaceStyle = styled[current] ?? EMPTY
  const [cssText, setCssText] = useState(() => styleToCss(style))
  useEffect(() => setCssText(styleToCss(styled[current] ?? EMPTY)), [current, draft?.name])

  const frameNow = readProps(style, '', FRAME_PROPS)
  const frameSource = assetIn(frameNow['border-image-source'])
  const frameFill = /\bfill\b/.test(frameNow['border-image-slice'])
  const frameSlice = sides(frameNow['border-image-slice'], 30)
  const frameWidth = sides(frameNow['border-image-width'], 12)
  const frameOutset = sides(frameNow['border-image-outset'], 0)
  const framePlacement = detectBorderPlacement(frameWidth, frameOutset)
  const [repeatX = 'stretch', repeatY = repeatX] = frameNow['border-image-repeat'].split(/\s+/).filter(Boolean) as RepeatMode[]
  const [sliceMode, setSliceMode] = useState<VectorLinkMode>(() => inferVectorLinkMode(frameSlice, true, true))

  useEffect(() => {
    setSliceMode(inferVectorLinkMode(sides(readProps(styled[current] ?? EMPTY, '', FRAME_PROPS)['border-image-slice'], 30), true, true))
  }, [current])

  const surfaces = skinSurfaces()
  const def = skinSurfaceDef(current)
  const surfaceLabel = def?.label ?? current
  const hasStyle = Object.keys(style).length > 0
  const cssErr = cssText.trim() ? cssProblem(cssText) : null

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

  if (!draft || !defaults) {
    return <div className="p-3 font-ui text-[11.5px] text-dim">Loading theme…</div>
  }

  const saveSurface = (next: SurfaceStyle) => {
    if (readOnly) return
    set({ surfaces: withKey(styled, current, Object.keys(next).length ? next : null) as Record<string, SurfaceStyle> })
  }
  const fromControls = (next: SurfaceStyle) => {
    saveSurface(next)
    setCssText(styleToCss(next))
  }
  const fromText = (next: string) => {
    setCssText(next)
    const parsed = cssToStyle(next)
    if (parsed) saveSurface(parsed)
  }

  const writeFrame = (next: {
    source?: string
    slice?: Sides
    fill?: boolean
    width?: Sides
    outset?: Sides
    across?: RepeatMode
    down?: RepeatMode
  }) => {
    if (readOnly) return
    const v = {
      source: frameSource,
      slice: frameSlice,
      fill: frameFill,
      width: frameWidth,
      outset: frameOutset,
      across: repeatX,
      down: repeatY,
      ...next
    }
    fromControls(
      writeProps(style, '', {
        'border-image-source': v.source ? assetValue(v.source) : null,
        'border-image-slice': v.source ? `${v.slice.join(' ')}${v.fill ? ' fill' : ''}` : null,
        'border-image-width': v.source ? v.width.map((n) => `${n}px`).join(' ') : null,
        'border-image-outset': v.source ? v.outset.map((n) => `${n}px`).join(' ') : null,
        'border-image-repeat': v.source ? `${v.across} ${v.down}` : null
      })
    )
  }

  const setColour = (id: SkinColour, v: string | null) => !readOnly && set({ colours: withKey(draft.colours, id, v) })
  const surfaceColours = (def?.colours ?? []).filter((id) => !TEXT_COLOUR_IDS.has(id))
  const textColours = (def?.colours ?? []).filter((id) => TEXT_COLOUR_IDS.has(id))

  const tabOptions = [
    { value: 'frameSpace' as const, label: 'Frame & Space', icon: <Frame className="h-3 w-3" /> },
    { value: 'look' as const, label: 'Look', icon: <Palette className="h-3 w-3" /> },
    { value: 'decors' as const, label: 'Decors', icon: <Sparkles className="h-3 w-3" /> },
    { value: 'css' as const, label: hasStyle ? 'CSS •' : 'CSS', icon: <Code2 className="h-3 w-3" /> }
  ]

  return (
    <div data-theme-editor-ui className="flex h-full min-h-0 flex-col gap-2 p-2.5">
      {/* Pinned Element bar */}
      <div className="flex shrink-0 flex-wrap items-center gap-1">
        <div className="min-w-[140px] flex-1">
          <BrowsePick
            value={current}
            options={surfaceOptions}
            placeholder="Pick a surface…"
            clearable={false}
            showGroup
            onChange={(id) => id && selectSurface(id)}
          />
        </div>
        <Button
          size="sm"
          variant={picking ? 'primary' : 'secondary'}
          icon={<Crosshair />}
          title="Click any element in the app to inspect it (turns off after picking)"
          onClick={startPick}
        >
          {picking ? (hovered ? hovered : 'Click…') : 'Pick'}
        </Button>
        <SurfaceCopyMenu
          surfaceId={current}
          surfaceLabel={surfaceLabel}
          style={style}
          globalFrame={draft.images.frame}
          allStyled={styled}
          disabled={readOnly}
          onApply={fromControls}
        />
        {(current === 'lock-screen' || current === 'lock-card') && (
          <Button
            size="sm"
            variant={lockPreview ? 'primary' : 'ghost'}
            icon={lockPreview ? <EyeOff /> : <Eye />}
            title={lockPreview ? 'Hide lock screen preview' : 'Preview lock screen'}
            onClick={() => useThemes.setState({ lockPreview: !lockPreview })}
          />
        )}
        {hasStyle && !readOnly && (
          <Button size="sm" variant="ghost" icon={<RotateCcw />} title={`Clear overrides on ${surfaceLabel}`} onClick={() => fromControls(EMPTY)} />
        )}
      </div>

      {/* 4 focused element tabs */}
      <ShellTabs value={tab} options={tabOptions} onChange={(next) => setTab(next)} />

      {/* Tab Body */}
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
        {tab === 'frameSpace' && (
          <>
            {def?.usesFrame && !frameSource && (
              <div className="flex flex-col gap-2 border-b border-line/25 pb-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-[10px] caps-12 text-dim">Shared panel frame</span>
                  <span className="border border-line/40 px-1.5 py-0.5 font-label text-[9px] caps text-faint">Global</span>
                </div>
                <PanelFrameEditor draft={draft} set={set} readOnly={readOnly} />
              </div>
            )}

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-[10px] caps-12 text-dim">
                  {def?.usesFrame ? `Edge override · ${surfaceLabel}` : `Edge frame · ${surfaceLabel}`}
                </span>
                <PictureField
                  compact
                  label="Edge image"
                  disabled={readOnly}
                  value={frameSource ?? null}
                  options={{ what: 'an edge picture' }}
                  onChange={(id) =>
                    writeFrame({
                      source: id ?? undefined,
                      outset: id && !frameSource ? outsetForPlacement(frameWidth, 'centered') : frameOutset
                    })
                  }
                />
              </div>

              {frameSource && (
                <>
                  <div className="flex justify-center">
                    <SliceView
                      asset={frameSource}
                      slice={frameSlice}
                      linkMode={sliceMode}
                      onLinkModeChange={setSliceMode}
                      disabled={readOnly}
                      className="max-w-[230px]"
                      onChange={(s) => writeFrame({ slice: s })}
                    />
                  </div>

                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-label text-[10px] caps-12 text-dim">Placement</span>
                      <Segmented
                        value={framePlacement}
                        options={BORDER_PLACEMENTS}
                        onChange={(p) => writeFrame({ outset: outsetForPlacement(frameWidth, p) })}
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="font-label text-[10px] caps-12 text-dim">Corner slice (px)</span>
                      <SidesField
                        value={frameSlice}
                        description="Corner slice"
                        mode={sliceMode}
                        onModeChange={setSliceMode}
                        min={0}
                        onChange={(s) => writeFrame({ slice: s })}
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="font-label text-[10px] caps-12 text-dim">Border width (px)</span>
                      <SidesField value={frameWidth} description="Border width" min={0} onChange={(w) => writeFrame({ width: w })} />
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="font-label text-[10px] caps-12 text-dim">Border outset (px)</span>
                      <SidesField value={frameOutset} description="Border outset" min={0} onChange={(o) => writeFrame({ outset: o })} />
                    </div>

                    <Fold label="Repeat & fill center">
                      <div className="flex flex-col gap-2 pt-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-ui text-[11px] text-dim">Horizontal</span>
                          <Segmented value={repeatX} options={[...REPEATS]} onChange={(r) => writeFrame({ across: r })} />
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-ui text-[11px] text-dim">Vertical</span>
                          <Segmented value={repeatY} options={[...REPEATS]} onChange={(r) => writeFrame({ down: r })} />
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-ui text-[11px] text-dim">Fill center</span>
                          <Toggle checked={frameFill} disabled={readOnly} onChange={(f) => writeFrame({ fill: f })} />
                        </div>
                      </div>
                    </Fold>
                  </div>
                </>
              )}
            </div>

            <div className="flex flex-col gap-2 border-t border-line/25 pt-2.5">
              <span className="font-label text-[10px] caps-12 text-dim">Spacing · {surfaceLabel}</span>
              <BoxSides style={style} onChange={fromControls} prop="padding" label="Padding" hint="Space inside this element between border and content, in px." />
              <BoxSides style={style} onChange={fromControls} prop="margin" label="Margin" hint="Space outside this element, in px." />
            </div>
          </>
        )}

        {tab === 'look' && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5 border-b border-line/25 pb-2.5">
              <span className="font-label text-[10px] caps-12 text-dim">Border, fill &amp; text size · {surfaceLabel}</span>
              <SurfaceStyleControls
                style={style}
                fallbackLine={roles.colours.line}
                fallbackBg={roles.colours.well}
                disabled={readOnly}
                onChange={fromControls}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-[10px] caps-12 text-dim">Colours used by {surfaceLabel}</span>
              {contrast !== null && (
                <StatusBadge tone={contrast >= 4.5 ? 'ok' : contrast >= 3 ? 'warn' : 'error'}>
                  {contrast}:1 {contrast >= 7 ? 'AAA' : contrast >= 4.5 ? 'AA' : 'Low'}
                </StatusBadge>
              )}
            </div>

            {surfaceColours.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {surfaceColours.map((id) => (
                  <SwatchChip
                    key={id}
                    label={COLOUR_LABEL.get(id) ?? id}
                    value={draft.colours[id] ?? null}
                    fallback={roles.colours[id]}
                    alpha
                    disabled={readOnly}
                    onChange={(v) => setColour(id, v)}
                  />
                ))}
              </div>
            ) : (
              <span className="font-ui text-[11px] text-faint">No surface colour tokens listed for {surfaceLabel}.</span>
            )}

            {(textColours.length > 0 || (def?.textRoles?.length ?? 0) > 0) && (
              <div className="flex flex-col gap-2 border-t border-line/25 pt-2.5">
                <span className="font-label text-[10px] caps-12 text-dim">Text on this surface</span>
                {textColours.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {textColours.map((id) => (
                      <TextColorSpecimen
                        key={id}
                        label={COLOUR_LABEL.get(id) ?? id}
                        value={draft.colours[id] ?? null}
                        fallback={roles.colours[id]}
                        background={id === 'on-accent' ? roles.colours.accent : roles.colours.panel}
                        disabled={readOnly}
                        onChange={(v) => setColour(id, v)}
                      />
                    ))}
                  </div>
                )}
                {(def?.textRoles ?? []).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {(def?.textRoles ?? []).map((role) => (
                      <TypeRoleSpecimen
                        key={role}
                        role={role}
                        label={TYPE_LABEL.get(role) ?? role}
                        draft={draft}
                        defaults={defaults}
                        set={set}
                        disabled={readOnly}
                        compact
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {tab === 'decors' && (
          <div className="flex flex-col gap-3">
            <DecorPlacement style={style} onChange={fromControls} part="::before" label="Decor 1" surface={current} disabled={readOnly} />
            <DecorPlacement style={style} onChange={fromControls} part="::after" label="Decor 2" surface={current} disabled={readOnly} />
          </div>
        )}

        {tab === 'css' && (
          <div className="flex flex-col gap-1.5">
            <span className="font-label text-[10px] caps-12 text-dim">Custom CSS · {surfaceLabel}</span>
            <Textarea
              value={cssText}
              disabled={readOnly}
              rows={12}
              spellCheck={false}
              placeholder={'padding: 12px;\nborder-style: solid;'}
              onChange={(e) => fromText(e.target.value)}
              className="font-mono text-[11.5px]"
            />
            {cssErr && <div className="font-ui text-[11px] text-warn">{cssErr}</div>}
          </div>
        )}
      </div>
    </div>
  )
}

/** Native snappable `ScreenSlate` #2: Theme Look (4 focused tabs: Palette, Type, Chrome, Scene & Audio). */
export function LookSlateContent() {
  const draft = useThemeStudioSession((s) => s.draft)
  const defaults = useThemeStudioSession((s) => s.defaults)
  const readOnly = useThemeStudioSession((s) => s.readOnly)
  const set = useThemeStudioSession((s) => s.set)
  const lookTab = useThemeStudioSession((s) => s.lookTab)
  const setLookTab = useThemeStudioSession((s) => s.setLookTab)

  if (!draft || !defaults) {
    return <div className="p-3 font-ui text-[11.5px] text-dim">Loading theme…</div>
  }

  const sectionProps: SectionProps = { draft, set, defaults, readOnly }

  const tabOptions: { value: ThemeLookTab; label: string; icon: React.ReactNode }[] = [
    { value: 'palette', label: 'Palette', icon: <Palette className="h-3 w-3" /> },
    { value: 'type', label: 'Type', icon: <Type className="h-3 w-3" /> },
    { value: 'chrome', label: 'Chrome', icon: <SlidersHorizontal className="h-3 w-3" /> },
    { value: 'scene', label: 'Scene & Audio', icon: <Image className="h-3 w-3" /> }
  ]

  return (
    <div data-theme-editor-ui className="flex h-full min-h-0 flex-col gap-2 p-2.5">
      <ShellTabs value={lookTab} options={tabOptions} onChange={setLookTab} />
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
        {lookTab === 'palette' && <ColoursSlate {...sectionProps} />}
        {lookTab === 'type' && <TypeSlate {...sectionProps} />}
        {lookTab === 'chrome' && <ChromeSlate {...sectionProps} />}
        {lookTab === 'scene' && (
          <>
            <SceneryPage {...sectionProps} />
            <div className="border-t border-line/25 pt-2.5">
              <SoundPage {...sectionProps} />
            </div>
          </>
        )}
      </div>
    </div>
  )
}
