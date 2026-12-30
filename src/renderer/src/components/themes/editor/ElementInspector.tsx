import { useCallback, useEffect, useMemo, useState } from 'react'
import { Code2, Crosshair, Eye, EyeOff, Frame, Palette, RotateCcw, Sparkles } from 'lucide-react'
import {
  COLOUR_NAMES,
  SHAPE_BOUNDS,
  TYPE_NAMES,
  skinSurfaceDef,
  skinSurfaces,
  type SkinColour,
  type SurfaceStyle
} from '@shared/themeLook'
import { BrowsePick, Button, ListPane, ListToggle, MainPane, ScrubNumber, Split, StatusBadge, Textarea, type BrowseOption } from '../../ui'
import { cssProblem, cssToStyle, styleToCss } from '../../../lib/skins/surfaceCss'
import { useRoleColours } from '../../../lib/skins/useRoleColours'
import { useThemes } from '../../../store/themes'
import { openThemeStudioSlate } from '../Themes'
import { contrastRatio } from '../../../lib/cssColors'
import { cn } from '../../../lib/cn'
import { EdgeTiling } from './EdgeTiling'
import { BoxSides } from './BoxSides'
import { DecorPlacement } from './DecorPlacement'
import { PanelFrameEditor } from './PicturesPage'
import { InspectorSection } from './InspectorSection'
import { SwatchChip } from './SwatchChip'
import { SurfaceCopyMenu } from './SurfaceCopyMenu'
import { SurfaceStyleControls } from './SurfaceStyleControls'
import { openSurfaceContextMenu, useLiveSurfaceContextMenu } from './surfaceContextMenu'
import { SurfaceSpecimen } from './SurfaceSpecimen'
import { TextColorSpecimen, TypeRoleSpecimen } from './TextSpecimen'
import { useSurfaceOutline, useSurfacePick } from './useSurfacePreview'
import { withKey, type SectionProps } from './edit'

type InspectSubTab = 'frameSpace' | 'look' | 'decors' | 'css'

const EMPTY: SurfaceStyle = {}
const COLOUR_LABEL = new Map(COLOUR_NAMES.map((c) => [c.id, c.label]))
const TYPE_LABEL = new Map(TYPE_NAMES.map((t) => [t.id, t.label]))
const TEXT_COLOUR_IDS = new Set<SkinColour>(['ink', 'dim', 'faint', 'on-accent'])

export function ElementInspector({
  draft,
  set,
  defaults,
  readOnly = false,
  requestedSurface,
  onRequestedSurfaceHandled
}: SectionProps & {
  requestedSurface?: string | null
  onRequestedSurfaceHandled?: () => void
}) {
  const [current, setCurrent] = useState(() => skinSurfaces().find((s) => s.id === 'panel')?.id ?? skinSurfaces()[0]?.id ?? 'app')
  const [subTab, setSubTab] = useState<InspectSubTab>('frameSpace')
  const [railOpen, setRailOpen] = useState(true)
  const [railWidth, setRailWidth] = useState(210)

  useEffect(() => {
    if (requestedSurface) {
      setCurrent(requestedSurface)
      onRequestedSurfaceHandled?.()
    }
  }, [requestedSurface, onRequestedSurfaceHandled])

  const styled = draft.surfaces ?? EMPTY
  const style = styled[current] ?? EMPTY
  const [text, setText] = useState(() => styleToCss(style))
  useEffect(() => setText(styleToCss(styled[current] ?? EMPTY)), [current])

  const save = (next: SurfaceStyle) => {
    if (readOnly) return
    set({ surfaces: withKey(styled, current, Object.keys(next).length ? next : null) as Record<string, SurfaceStyle> })
  }
  const fromControls = (next: SurfaceStyle) => {
    save(next)
    setText(styleToCss(next))
  }
  const fromText = (next: string) => {
    setText(next)
    const parsed = cssToStyle(next)
    if (parsed) save(parsed)
  }

  const { picking, hovered, pick } = useSurfacePick(useCallback((id: string) => setCurrent(id), []))
  useSurfaceOutline(current)
  useLiveSurfaceContextMenu({
    enabled: true,
    draft,
    set,
    readOnly,
    onInspect: setCurrent,
    onApplied: (id, next) => {
      if (id === current) setText(styleToCss(next))
    }
  })

  const roles = useRoleColours()
  const lockPreview = useThemes((s) => s.lockPreview)
  const surfaces = skinSurfaces()
  const def = skinSurfaceDef(current)
  const label = def?.label ?? current
  const problem = text.trim() ? cssProblem(text) : null
  const hasStyle = Object.keys(style).length > 0

  const surfaceOptions = useMemo<BrowseOption[]>(
    () =>
      surfaces.map((s) => ({
        value: s.id,
        label: s.label,
        group: s.group,
        note: styled[s.id] ? `${s.id} · custom` : s.id,
        leading: styled[s.id] ? <span className="h-2 w-2 shrink-0 bg-accent" title="Styled" /> : <span className="h-2 w-2 shrink-0 border border-line/50" />
      })),
    [surfaces, styled]
  )

  const groupedSurfaces = useMemo(() => {
    const map = new Map<string, typeof surfaces>()
    for (const s of surfaces) {
      const list = map.get(s.group) ?? []
      list.push(s)
      map.set(s.group, list)
    }
    return [...map.entries()]
  }, [surfaces])

  const contrast = useMemo(() => {
    if (!def?.contrastPair) return null
    const [bgRole, fgRole] = def.contrastPair
    return contrastRatio(roles.colours[bgRole], roles.colours[fgRole], roles.colours.bg)
  }, [def?.contrastPair, roles.colours])

  const setColour = (id: SkinColour, v: string | null) => !readOnly && set({ colours: withKey(draft.colours, id, v) })
  const shape = draft.shape
  const baseShape = defaults.shape ?? {}

  const surfaceColours = (def?.colours ?? []).filter((id) => !TEXT_COLOUR_IDS.has(id))
  const textColours = (def?.colours ?? []).filter((id) => TEXT_COLOUR_IDS.has(id))

  return (
    <div data-theme-editor-ui className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
      {/* Pinned element picker strip */}
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-line/25 pb-2">
        <div className="min-w-40 flex-1">
          <BrowsePick
            value={current}
            options={surfaceOptions}
            placeholder="Pick an element to inspect"
            clearable={false}
            showGroup
            onChange={(id) => id && setCurrent(id)}
          />
        </div>
        <Button size="sm" variant={picking ? 'primary' : 'secondary'} icon={<Crosshair />} onClick={pick}>
          {picking ? (hovered ? `Click: ${hovered}` : 'Click element…') : 'Pick'}
        </Button>
        {(current === 'lock-screen' || current === 'lock-card') && (
          <Button
            size="sm"
            variant={lockPreview ? 'primary' : 'secondary'}
            icon={lockPreview ? <EyeOff /> : <Eye />}
            onClick={() => {
              const next = !lockPreview
              useThemes.setState({ lockPreview: next })
              if (next) openThemeStudioSlate(useThemes.getState().preview?.id ?? useThemes.getState().active.id)
            }}
          >
            {lockPreview ? 'Hide lock' : 'Preview lock'}
          </Button>
        )}
        <SurfaceCopyMenu
          surfaceId={current}
          surfaceLabel={label}
          style={style}
          globalFrame={draft.images.frame}
          allStyled={styled}
          disabled={readOnly}
          onApply={fromControls}
        />
        {hasStyle && !readOnly && (
          <Button
            size="sm"
            variant="ghost"
            icon={<RotateCcw />}
            title="Clear custom overrides on this surface"
            onClick={() => fromControls(EMPTY)}
          >
            Reset
          </Button>
        )}
      </div>

      {/* Collapsible / resizable Split: optional surface rail on left + focused sub-tabbed inspector on right */}
      <div className="flex min-h-0 min-w-0 flex-1">
        <ListToggle open={railOpen} onToggle={() => setRailOpen((v) => !v)} what="surfaces list" />
        <div className="min-h-0 min-w-0 flex-1 pl-1.5">
          <Split>
            <ListPane
              id="theme-inspect-surfaces"
              open={railOpen}
              width={railWidth}
              min={150}
              max={280}
              reset={190}
              onWidth={setRailWidth}
              onClose={() => setRailOpen(false)}
            >
              <div className="flex h-full flex-col gap-2 overflow-y-auto border border-line/35 tone-panel-40 p-1.5">
                {groupedSurfaces.map(([group, list]) => (
                  <div key={group} className="flex flex-col gap-0.5">
                    <span className="px-1 font-label text-[9.5px] caps-12 text-faint">{group}</span>
                    {list.map((s) => {
                      const active = s.id === current
                      const edited = Boolean(styled[s.id])
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setCurrent(s.id)}
                          onContextMenu={(e) =>
                            openSurfaceContextMenu(e, {
                              surfaceId: s.id,
                              draft,
                              set,
                              readOnly,
                              onInspect: setCurrent,
                              onApplied: (id, next) => {
                                if (id === current) setText(styleToCss(next))
                              }
                            })
                          }
                          title="Click to inspect · Right-click to copy or paste frame, spacing, decors, or all"
                          className={cn(
                            'flex items-center gap-1.5 px-1.5 py-1 text-left font-ui text-[11px] transition-colors cursor-pointer',
                            active ? 'border-l-2 border-l-accent tone-well-70 text-ink' : 'text-dim hover:tone-well-40 hover:text-ink'
                          )}
                        >
                          <span className={cn('h-1.5 w-1.5 shrink-0', edited ? 'bg-accent' : 'border border-line/50')} />
                          <span className="truncate">{s.label}</span>
                        </button>
                      )
                    })}
                  </div>
                ))}
              </div>
            </ListPane>

            <MainPane id="theme-inspect-main">
              <div className="flex min-h-0 flex-1 flex-col gap-2.5">
                {/* 4 focused element sub-tabs matching Live Editor */}
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/25 pb-1.5">
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        { id: 'frameSpace', label: 'Frame & Space', icon: <Frame className="h-3 w-3" /> },
                        { id: 'look', label: 'Look', icon: <Palette className="h-3 w-3" /> },
                        { id: 'decors', label: 'Decors', icon: <Sparkles className="h-3 w-3" /> },
                        { id: 'css', label: hasStyle ? 'CSS •' : 'CSS', icon: <Code2 className="h-3 w-3" /> }
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSubTab(t.id)}
                        className={cn(
                          'inline-flex h-7 items-center gap-1.5 border px-2.5 font-label text-[10.5px] caps-12 transition-colors cursor-pointer',
                          subTab === t.id
                            ? 'border-accent bg-accent/15 text-accent'
                            : 'border-line/40 tone-panel-40 text-dim hover:border-line hover:text-ink'
                        )}
                      >
                        {t.icon}
                        {t.label}
                      </button>
                    ))}
                  </div>
                  {contrast !== null && (
                    <StatusBadge tone={contrast >= 4.5 ? 'ok' : contrast >= 3 ? 'warn' : 'error'}>
                      {contrast}:1 {contrast >= 7 ? 'AAA' : contrast >= 4.5 ? 'AA' : 'Low'}
                    </StatusBadge>
                  )}
                </div>

                {/* Controls + Live Element Specimen side-by-side */}
                <div className="grid min-h-0 flex-1 grid-cols-1 items-start gap-4 overflow-y-auto pr-1 @3xl:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]">
                  <div className="flex min-w-0 flex-col gap-3">
                    {subTab === 'frameSpace' && (
                      <>
                        {def?.usesFrame && (
                          <InspectorSection
                            title="Shared panel frame"
                            hint="9-slice frame shared by panels. Right-click this panel or any surface in the list to copy it onto another element."
                            actions={<span className="border border-line/40 px-1.5 py-0.5 font-label text-[9px] caps text-faint">Global</span>}
                          >
                            <PanelFrameEditor draft={draft} set={set} readOnly={readOnly} />
                          </InspectorSection>
                        )}

                        <InspectorSection
                          title={def?.usesFrame ? `Edge override · ${label}` : 'Edge picture'}
                          hint={def?.usesFrame ? 'Optional surface-only 9-slice border overriding the shared panel frame.' : '9-slice image border for this surface.'}
                        >
                          <EdgeTiling style={style} onChange={fromControls} disabled={readOnly} />
                        </InspectorSection>

                        <InspectorSection title={`Spacing · ${label}`} hint="Tune padding and margin right alongside the frame.">
                          <BoxSides style={style} onChange={fromControls} prop="padding" label="Padding" hint="Space inside this element, in px." />
                          <BoxSides style={style} onChange={fromControls} prop="margin" label="Margin" hint="Space around this element, in px." />
                        </InspectorSection>
                      </>
                    )}

                    {subTab === 'look' && (
                      <>
                        <InspectorSection
                          title={`Direct overrides · ${label}`}
                          hint="Border width (0px hides the border), border/background colour, and font size for this element only."
                        >
                          <SurfaceStyleControls
                            style={style}
                            fallbackLine={roles.colours.line}
                            fallbackBg={roles.colours.well}
                            disabled={readOnly}
                            onChange={fromControls}
                          />
                        </InspectorSection>

                        {(surfaceColours.length > 0 || textColours.length > 0) && (
                          <InspectorSection
                            title="Colours"
                            hint="Theme colour tokens used by this element."
                            actions={<span className="border border-line/40 px-1.5 py-0.5 font-label text-[9px] caps text-faint">Global</span>}
                          >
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
                            </div>
                          </InspectorSection>
                        )}

                        {def?.textRoles?.length ? (
                          <InspectorSection
                            title="Text styles"
                            hint="Click any chip to tune font, size, weight, tracking, or case."
                            actions={<span className="border border-line/40 px-1.5 py-0.5 font-label text-[9px] caps text-faint">Global</span>}
                          >
                            <div className="flex flex-wrap gap-1.5">
                              {def.textRoles.map((role) => (
                                <TypeRoleSpecimen
                                  key={role}
                                  role={role}
                                  label={TYPE_LABEL.get(role) ?? role}
                                  draft={draft}
                                  set={set}
                                  defaults={defaults}
                                  disabled={readOnly}
                                  compact
                                />
                              ))}
                            </div>
                          </InspectorSection>
                        ) : null}

                        {def?.usesBlur && (
                          <InspectorSection
                            title="Blur & solidity"
                            actions={<span className="border border-line/40 px-1.5 py-0.5 font-label text-[9px] caps text-faint">Global</span>}
                          >
                            <div className="grid max-w-sm grid-cols-2 gap-1.5">
                              <ScrubNumber
                                label="Blur"
                                title="Backdrop blur radius on frosted panels"
                                unit="px"
                                value={shape.blur ?? baseShape.blur ?? SHAPE_BOUNDS.blur.min}
                                min={SHAPE_BOUNDS.blur.min}
                                max={SHAPE_BOUNDS.blur.max}
                                step={1}
                                defaultValue={baseShape.blur}
                                onChange={(v) => !readOnly && set({ shape: withKey(shape, 'blur', v === baseShape.blur ? undefined : v) })}
                              />
                              <ScrubNumber
                                label="Solid"
                                title="Pushes translucent panels toward solid."
                                value={shape.solidity ?? baseShape.solidity ?? SHAPE_BOUNDS.solidity.min}
                                min={SHAPE_BOUNDS.solidity.min}
                                max={SHAPE_BOUNDS.solidity.max}
                                step={0.05}
                                defaultValue={baseShape.solidity}
                                onChange={(v) => !readOnly && set({ shape: withKey(shape, 'solidity', v === baseShape.solidity ? undefined : v) })}
                              />
                            </div>
                          </InspectorSection>
                        )}
                      </>
                    )}

                    {subTab === 'decors' && (
                      <InspectorSection title="Decorations" hint="Pinned corner clasps, decals or ornaments on this surface.">
                        <DecorPlacement style={style} onChange={fromControls} part="::before" label="Decor 1" surface={current} disabled={readOnly} />
                        <DecorPlacement style={style} onChange={fromControls} part="::after" label="Decor 2" surface={current} disabled={readOnly} />
                      </InspectorSection>
                    )}

                    {subTab === 'css' && (
                      <InspectorSection title={`Raw CSS · ${current}`} hint="Scoped directly to this surface. Supports nested selectors and &::before / &::after.">
                        <Textarea
                          mono
                          rows={12}
                          disabled={readOnly}
                          value={text}
                          onChange={(e) => fromText(e.target.value)}
                          placeholder={'padding: 12px;\n&::before {\n  content: "";\n}'}
                        />
                        {problem && <span className="text-[11.5px] text-alert">{problem}</span>}
                      </InspectorSection>
                    )}
                  </div>

                  {/* Sticky live specimen of the inspected surface (right-click to copy/paste) */}
                  <div className="min-w-0 @3xl:sticky @3xl:top-0">
                    <SurfaceSpecimen
                      surfaceId={current}
                      onContextMenu={(e) =>
                        openSurfaceContextMenu(e, {
                          surfaceId: current,
                          draft,
                          set,
                          readOnly,
                          onApplied: (id, next) => {
                            if (id === current) setText(styleToCss(next))
                          }
                        })
                      }
                    />
                  </div>
                </div>
              </div>
            </MainPane>
          </Split>
        </div>
      </div>
    </div>
  )
}
