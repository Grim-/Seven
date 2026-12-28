import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, RotateCcw, Workflow } from 'lucide-react'
import { propertyInputs, type MapInputSpec } from '@shared/graphTypes'
import type { MapRecipeDef } from '@shared/extensions/mapGen/recipes'
import { MAP_SIDE_MAX, MAP_SIDE_MIN } from '@shared/mapLayers/mapSide'
import { ActionBar, SearchBar, SeedField, TunableRow, VectorField, openMenu, type MenuItem } from '../../ui'
import { PictureHeading } from '../../canvasEditor/PictureGrid'
import { InlinePortEditor, hasPortEditor, portEditorCompact } from '../../nodeGraph/portEditors'
import { cn } from '../../../lib/cn'
import { MapRecipeThumb } from './RecipeGallery'
import { recipeUseOf } from './recipeUse'
import { NO_SETTINGS, settingsChanged, withSetting, type RecipeSettings } from './recipeSettings'

/** A recipe's exposed properties with a control, in its order, grouped under their sections (unnamed first). */
function sectionsOf(recipe: MapRecipeDef): [string, MapInputSpec[]][] {
  const groups = new Map<string, MapInputSpec[]>([['', []]])
  for (const spec of propertyInputs(recipe.graph).filter(hasPortEditor)) groups.set(spec.section ?? '', [...(groups.get(spec.section ?? '') ?? []), spec])
  return [...groups].filter(([name, specs]) => name === '' || specs.length > 0)
}

/**
 * A recipe ready to run: its picture and name, its seed, one control per exposed property (by its type, grouped by
 * section, each with its own reset), and Reset to defaults and Edit graph at the bottom (and on right-click).
 * In `compact` mode (used by MapMutatorSlate), omits duplicate header/seed/actions, adds property search + Changed
 * filter when > 4 properties exist, and packs compact controls into a dense 2-column collapsible grid.
 */
export function RecipeRunner({
  recipe,
  settings,
  onChange,
  onEditGraph,
  compact = false
}: {
  recipe: MapRecipeDef
  settings: RecipeSettings
  onChange: (next: RecipeSettings) => void
  onEditGraph: () => void
  compact?: boolean
}) {
  const { graph } = recipe
  const [query, setQuery] = useState('')
  const [changedOnly, setChangedOnly] = useState(false)
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())

  const sections = useMemo(() => sectionsOf(recipe), [recipe])
  const allSpecs = useMemo(() => sections.flatMap(([, specs]) => specs), [sections])
  const changedCount = useMemo(
    () => allSpecs.filter((s) => settings.values[s.id] !== undefined).length,
    [allSpecs, settings.values]
  )

  const actions: MenuItem[] = [
    { label: 'Reset to defaults', icon: <RotateCcw className="h-3.5 w-3.5" />, disabled: !settingsChanged(settings), onSelect: () => onChange(NO_SETTINGS) },
    { label: 'Edit graph', icon: <Workflow className="h-3.5 w-3.5" />, hint: 'Open it in the generator with these settings', onSelect: onEditGraph }
  ]

  if (compact) {
    const q = query.trim().toLowerCase()
    const showToolbar = allSpecs.length > 4
    const toggleSection = (key: string) =>
      setCollapsed((prev) => {
        const next = new Set(prev)
        if (next.has(key)) next.delete(key)
        else next.add(key)
        return next
      })

    let shownTotal = 0
    const renderedSections = sections.map(([name, specs]) => {
      const visible = specs.filter((spec) => {
        if (changedOnly && settings.values[spec.id] === undefined) return false
        if (q && !spec.label.toLowerCase().includes(q) && !(spec.hint ?? '').toLowerCase().includes(q) && !name.toLowerCase().includes(q)) return false
        return true
      })
      if (!visible.length) return null
      shownTotal += visible.length
      const secKey = `${recipe.id}:${name}`
      const isCollapsed = collapsed.has(secKey)
      const secChanged = visible.filter((s) => settings.values[s.id] !== undefined).length

      return (
        <section key={name || '-'} className="flex flex-col gap-1.5">
          {name && (
            <button
              type="button"
              onClick={() => toggleSection(secKey)}
              className="flex items-center justify-between border-b border-line/35 pb-1 text-left cursor-pointer"
            >
              <span className="inline-flex items-center gap-1 font-label text-[10px] font-semibold caps-10 text-dim">
                {isCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                {name}
              </span>
              <span className={cn('font-data text-[10px]', secChanged ? 'text-accent' : 'text-faint')}>
                {secChanged ? `${secChanged} edited` : visible.length}
              </span>
            </button>
          )}
          {!isCollapsed && (
            <div className="grid grid-cols-2 gap-1.5">
              {visible.map((spec) => {
                const setVal = settings.values[spec.id]
                const isCompact = portEditorCompact(spec)
                if (isCompact) {
                  return (
                    <div
                      key={spec.id}
                      className={cn(
                        'min-w-0',
                        setVal !== undefined && 'ring-1 ring-accent/60'
                      )}
                      onContextMenu={(e) =>
                        openMenu(e, spec.label, [
                          {
                            label: 'Reset to default',
                            icon: <RotateCcw className="h-3.5 w-3.5" />,
                            disabled: setVal === undefined,
                            onSelect: () => onChange(withSetting(settings, spec.id, undefined))
                          }
                        ])
                      }
                    >
                      <InlinePortEditor
                        compact
                        wide
                        spec={spec}
                        value={setVal ?? spec.stored}
                        onChange={(value) => onChange(withSetting(settings, spec.id, value))}
                      />
                    </div>
                  )
                }
                return (
                  <div key={spec.id} className="col-span-2 min-w-0">
                    <TunableRow
                      label={spec.label}
                      hint={spec.hint}
                      wide
                      changed={setVal !== undefined}
                      onReset={() => onChange(withSetting(settings, spec.id, undefined))}
                    >
                      <InlinePortEditor wide spec={spec} value={setVal ?? spec.stored} onChange={(value) => onChange(withSetting(settings, spec.id, value))} />
                    </TunableRow>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      )
    })

    return (
      <div className="flex min-h-0 flex-1 flex-col" onContextMenu={(e) => openMenu(e, recipe.name, actions)}>
        {showToolbar && (
          <div className="flex shrink-0 items-center gap-1.5 border-b border-line/35 tone-panel-40 px-2.5 py-1.5">
            <div className="min-w-0 flex-1">
              <SearchBar value={query} onChange={setQuery} onClear={() => setQuery('')} placeholder="Filter properties…" />
            </div>
            <button
              type="button"
              onClick={() => setChangedOnly((v) => !v)}
              className={cn(
                'h-7 shrink-0 border px-2 font-ui text-[10.5px] transition-colors cursor-pointer',
                changedOnly ? 'border-accent bg-accent/15 text-accent' : 'border-line/50 tone-well-40 text-dim hover:border-line hover:text-ink'
              )}
            >
              {changedCount ? `Changed (${changedCount})` : 'Changed'}
            </button>
          </div>
        )}
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-2.5">
          {allSpecs.length === 0 ? (
            <div className="py-4 text-center text-[11px] text-dim">
              No exposed properties on this mutator yet. Click <span className="text-ink">Graph</span> to expose properties.
            </div>
          ) : shownTotal === 0 ? (
            <div className="py-4 text-center text-[11px] text-dim">No matching properties.</div>
          ) : (
            renderedSections
          )}
        </div>
      </div>
    )
  }

  const row = (spec: MapInputSpec) => {
    const set = settings.values[spec.id]
    return (
      <TunableRow key={spec.id} label={spec.label} hint={spec.hint} wide changed={set !== undefined} onReset={() => onChange(withSetting(settings, spec.id, undefined))}>
        <InlinePortEditor wide spec={spec} value={set ?? spec.stored} onChange={(value) => onChange(withSetting(settings, spec.id, value))} />
      </TunableRow>
    )
  }
  return (
    <div className="flex flex-col" onContextMenu={(e) => openMenu(e, recipe.name, actions)}>
      <div className="flex items-center gap-2 border-b border-line/50 p-1.5" title={recipe.description}>
        <div className="relative h-16 w-24 shrink-0 border border-line/40">
          <MapRecipeThumb recipe={recipe} className="h-full w-full" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate font-ui text-[12px] font-semibold text-ink">{recipe.name}</span>
          <span className="font-data text-[10px] text-faint">{recipe.category}</span>
        </div>
      </div>
      <TunableRow label="Seed" hint="The same seed makes the same map" changed={settings.seed !== undefined} onReset={() => onChange({ ...settings, seed: undefined })}>
        <SeedField value={settings.seed ?? String(graph.seed ?? '')} onChange={(seed) => onChange({ ...settings, seed })} />
      </TunableRow>
      {recipeUseOf(graph) === 'make' && (
        <TunableRow label="Map size" hint="Width and height in tiles" wide changed={settings.size !== undefined} onReset={() => onChange({ ...settings, size: undefined })}>
          <VectorField
            dense
            proportional
            commitOnRelease
            labels={['W', 'H']}
            min={MAP_SIDE_MIN}
            max={MAP_SIDE_MAX}
            step={8}
            value={settings.size ?? [graph.width, graph.height]}
            onChange={([w, h]) => onChange({ ...settings, size: [Math.max(MAP_SIDE_MIN, Math.round(w)), Math.max(MAP_SIDE_MIN, Math.round(h))] })}
          />
        </TunableRow>
      )}
      {sections.map(([name, specs]) => (
        <section key={name || '-'}>
          {name && <PictureHeading>{name}</PictureHeading>}
          {specs.map(row)}
        </section>
      ))}
      <ActionBar row items={actions} className="border-t border-line/50 p-1.5" />
    </div>
  )
}
