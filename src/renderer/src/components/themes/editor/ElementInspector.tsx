import { useCallback, useEffect, useMemo, useState } from 'react'
import { Crosshair, Eye, EyeOff, RotateCcw } from 'lucide-react'
import {
  COLOUR_NAMES,
  SHAPE_BOUNDS,
  skinSurfaceDef,
  skinSurfaces,
  type SkinColour,
  type SurfaceStyle
} from '@shared/themeLook'
import { BrowsePick, Button, Fold, ScrubNumber, StatusBadge, Textarea, type BrowseOption } from '../../ui'
import { cssProblem, cssToStyle, styleToCss } from '../../../lib/skins/surfaceCss'
import { useRoleColours } from '../../../lib/skins/useRoleColours'
import { useThemes } from '../../../store/themes'
import { openThemeStudioSlate } from '../Themes'
import { contrastRatio } from '../../../lib/cssColors'
import { ColorTune } from './ColorTune'
import { EdgeTiling } from './EdgeTiling'
import { BoxSides } from './BoxSides'
import { DecorPlacement } from './DecorPlacement'
import { PanelFrameEditor } from './PicturesPage'
import { TypeRolePicker } from './TypePage'
import { InspectorSection } from './InspectorSection'
import { useSurfaceOutline, useSurfacePick } from './useSurfacePreview'
import { withKey, type SectionProps } from './edit'

const EMPTY: SurfaceStyle = {}
const COLOUR_LABEL = new Map(COLOUR_NAMES.map((c) => [c.id, c.label]))

export function ElementInspector({ draft, set, defaults }: SectionProps) {
  const [current, setCurrent] = useState(() => skinSurfaces().find((s) => s.id === 'panel')?.id ?? skinSurfaces()[0]?.id ?? 'app')
  const styled = draft.surfaces ?? EMPTY
  const style = styled[current] ?? EMPTY
  const [text, setText] = useState(() => styleToCss(style))
  useEffect(() => setText(styleToCss(styled[current] ?? EMPTY)), [current])

  const save = (next: SurfaceStyle) =>
    set({ surfaces: withKey(styled, current, Object.keys(next).length ? next : null) as Record<string, SurfaceStyle> })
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
        note: styled[s.id] ? `${s.id} · custom CSS` : s.id,
        leading: styled[s.id] ? <span className="h-2 w-2 shrink-0 bg-accent" title="Styled" /> : <span className="h-2 w-2 shrink-0 border border-line/50" />
      })),
    [surfaces, styled]
  )

  const contrast = useMemo(() => {
    if (!def?.contrastPair) return null
    const [bgRole, fgRole] = def.contrastPair
    return contrastRatio(roles.colours[bgRole], roles.colours[fgRole], roles.colours.bg)
  }, [def?.contrastPair, roles.colours])

  const setColour = (id: SkinColour, v: string | null) => set({ colours: withKey(draft.colours, id, v) })
  const shape = draft.shape
  const baseShape = defaults.shape ?? {}

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5">
      {/* Pinned element picker strip */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line/25 pb-2">
        <div className="min-w-44 max-w-64 flex-1">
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
          {picking ? (hovered ? `Click: ${hovered}` : 'Click any element…') : 'Pick on screen'}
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
            {lockPreview ? 'Hide lock preview' : 'Preview lock'}
          </Button>
        )}
        {hasStyle && (
          <Button
            size="sm"
            variant="ghost"
            icon={<RotateCcw />}
            title="Clear custom CSS on this surface"
            onClick={() => fromControls(EMPTY)}
          >
            Reset surface
          </Button>
        )}
      </div>

      {/* Balanced 3-column desktop inspector */}
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        <div className="grid grid-cols-1 items-start gap-x-5 gap-y-3 lg:grid-cols-2 2xl:grid-cols-3">
          {/* Col 1: Colours + Spacing + Text styles */}
          <div className="flex min-w-0 flex-col gap-3">
            {def?.colours?.length ? (
              <InspectorSection
                title={`Colours · ${label}`}
                actions={
                  contrast !== null && (
                    <StatusBadge tone={contrast >= 4.5 ? 'ok' : contrast >= 3 ? 'warn' : 'error'}>
                      {contrast}:1 {contrast >= 7 ? 'AAA' : contrast >= 4.5 ? 'AA' : 'Low'}
                    </StatusBadge>
                  )
                }
              >
                {def.colours.map((id) => (
                  <ColorTune
                    key={id}
                    label={COLOUR_LABEL.get(id) ?? id}
                    value={draft.colours[id] ?? null}
                    fallback={roles.colours[id]}
                    alpha
                    onChange={(v) => setColour(id, v)}
                  />
                ))}
              </InspectorSection>
            ) : null}

            <InspectorSection title="Spacing">
              <BoxSides style={style} onChange={fromControls} prop="padding" label="Padding" hint="Space inside this element, in px." />
              <BoxSides style={style} onChange={fromControls} prop="margin" label="Margin" hint="Space around this element, in px." />
            </InspectorSection>

            {def?.textRoles?.length ? (
              <InspectorSection title={`Text · ${label}`} hint="Typography roles rendered inside this element.">
                <TypeRolePicker roles={def.textRoles} draft={draft} set={set} defaults={defaults} />
              </InspectorSection>
            ) : null}
          </div>

          {/* Col 2: Border & Surface + Global Panel Frame */}
          <div className="flex min-w-0 flex-col gap-3">
            <InspectorSection title="Border & surface">
              {def?.usesBlur && (
                <div className="grid grid-cols-2 gap-1.5">
                  <ScrubNumber
                    label="Blur"
                    unit="px"
                    value={shape.blur ?? baseShape.blur ?? SHAPE_BOUNDS.blur.min}
                    min={SHAPE_BOUNDS.blur.min}
                    max={SHAPE_BOUNDS.blur.max}
                    step={1}
                    defaultValue={baseShape.blur}
                    onChange={(v) => set({ shape: withKey(shape, 'blur', v === baseShape.blur ? undefined : v) })}
                  />
                  <ScrubNumber
                    label="Solid"
                    title="Pushes translucent panels toward solid."
                    value={shape.solidity ?? baseShape.solidity ?? SHAPE_BOUNDS.solidity.min}
                    min={SHAPE_BOUNDS.solidity.min}
                    max={SHAPE_BOUNDS.solidity.max}
                    step={0.05}
                    defaultValue={baseShape.solidity}
                    onChange={(v) => set({ shape: withKey(shape, 'solidity', v === baseShape.solidity ? undefined : v) })}
                  />
                </div>
              )}
              <EdgeTiling style={style} onChange={fromControls} />
              {def?.usesFrame && (
                <Fold label="Global panel frame" note={draft.images.frame ? 'active' : 'none'} defaultOpen={Boolean(draft.images.frame)}>
                  <div className="pt-1">
                    <PanelFrameEditor draft={draft} set={set} />
                  </div>
                </Fold>
              )}
            </InspectorSection>
          </div>

          {/* Col 3: Decorations + Raw CSS */}
          <div className="flex min-w-0 flex-col gap-3">
            <InspectorSection title="Decorations">
              <DecorPlacement style={style} onChange={fromControls} part="::before" label="First" surface={current} />
              <DecorPlacement style={style} onChange={fromControls} part="::after" label="Second" surface={current} />
            </InspectorSection>

            <Fold label={`Raw CSS (${current})`} note={hasStyle ? 'edited' : undefined} defaultOpen={Boolean(problem)}>
              <div className="flex flex-col gap-1.5 pt-1">
                <Textarea
                  mono
                  rows={6}
                  value={text}
                  onChange={(e) => fromText(e.target.value)}
                  placeholder={'padding: 12px;\n&::before {\n  content: "";\n}'}
                />
                {problem && <span className="text-[11.5px] text-alert">{problem}</span>}
              </div>
            </Fold>
          </div>
        </div>
      </div>
    </div>
  )
}
