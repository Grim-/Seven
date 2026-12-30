import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Plus } from 'lucide-react'
import { cn } from '../../lib/cn'
import { failed } from '../../lib/notify'
import { useSlashFocus } from '../../lib/useSlashFocus'
import { EmptyState, TokenFilterInput, openMenu, usePicker, type MenuItem } from '../ui'
import { StudioRecipeCard } from './StudioRecipeCard'
import { StudioStartTile } from './StudioStartTile'
import type { StudioNewEntries, StudioRecipe } from './studioTypes'
import { usePropertyNames } from './usePropertyNames'
import { useStudioFilter, useStudioQuery, type StudioQuery } from './useStudioFilter'

function groupByCategory(recipes: readonly StudioRecipe[]): [string, StudioRecipe[]][] {
  const groups = new Map<string, StudioRecipe[]>()
  for (const r of recipes) {
    const key = r.category ?? ''
    groups.set(key, [...(groups.get(key) ?? []), r])
  }
  return [...groups]
}

/** A labelled group in the gallery: its name, a rule, and how many it holds. */
function GroupHeading({ label, count }: { label: string; count?: number }) {
  return (
    <div className="flex items-center gap-2 font-label text-[10px] font-bold caps-12 text-accent">
      {label}
      <span className="h-px flex-1 bg-line/40" aria-hidden />
      {count !== undefined && <span className="font-data text-faint">{count}</span>}
    </div>
  )
}

const CARD_GRID = 'grid grid-cols-[repeat(auto-fill,minmax(232px,1fr))] gap-3'

/**
 * Starts, then recipes grouped by category, with search and `#tag` filters. The search is the page's `query`, else the
 * search bar of the `PickerFrame` it sits in (its `options` then go beside that bar, and Enter picks the first), else
 * its own box. Picking one creates it.
 */
export function StudioRecipeGallery({
  entries,
  onDone,
  autoFocus = false,
  slashFocus = false,
  query
}: {
  entries: StudioNewEntries
  onDone?: () => void
  autoFocus?: boolean
  slashFocus?: boolean
  /** The page's search, shown by the page; the gallery then has no box of its own. */
  query?: StudioQuery
}) {
  const picker = usePicker()
  const own = useStudioQuery()
  const pickerQuery = useMemo<StudioQuery | null>(
    () => (picker ? { text: picker.query, setText: picker.setQuery, tags: picker.tags, setTags: picker.setTags } : null),
    [picker]
  )
  const filter = useStudioFilter(entries.recipes, query ?? pickerQuery ?? own)
  const nameOf = usePropertyNames(entries.recipes)
  const [busy, setBusy] = useState(false)
  const search = useRef<HTMLInputElement>(null)
  useSlashFocus(search, slashFocus)
  useEffect(() => {
    if (autoFocus) search.current?.focus()
  }, [autoFocus])

  const groups = useMemo(() => groupByCategory(filter.shown), [filter.shown])
  const starts = filter.filtering ? [] : entries.starts
  const hasRecipes = entries.recipes.length > 0
  const ownSearch = hasRecipes && !query && !picker
  const ownOptions = picker ? null : entries.options
  const hasBar = Boolean(ownSearch || ownOptions)

  const publish = picker?.publish
  const shownCount = filter.shown.length
  const total = entries.recipes.length
  const tagOptions = filter.tagOptions
  useEffect(() => {
    publish?.({ typeOptions: [], tagOptions, count: shownCount, total })
  }, [publish, tagOptions, shownCount, total])

  const run = async (work: () => Promise<unknown> | void) => {
    if (busy) return
    setBusy(true)
    try {
      await work()
      onDone?.()
    } catch (err) {
      failed('Could not create it')(err)
    } finally {
      setBusy(false)
    }
  }
  const pick = (recipeId: string) => run(() => entries.create(recipeId))

  const menuFor = (r: StudioRecipe): MenuItem[] => [
    { label: entries.pickLabel ?? 'Create', icon: <Plus className="h-3.5 w-3.5" />, onSelect: () => void pick(r.id) },
    ...(entries.recipeMenu?.(r) ?? [])
  ]

  const pickFirst = (): boolean => {
    const start = starts[0]
    const recipe = filter.shown[0]
    if (!start && !recipe) return false
    void (start ? run(start.create) : pick(recipe.id))
    return true
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || e.defaultPrevented || !(e.target instanceof HTMLInputElement)) return
    if (pickFirst()) e.preventDefault()
  }

  const pickerKeys = picker?.keys
  useEffect(() => {
    if (!pickerKeys) return
    pickerKeys.current = { move: () => false, open: pickFirst }
    return () => {
      pickerKeys.current = null
    }
  })

  return (
    <div className="flex min-h-0 flex-col" onKeyDown={picker ? undefined : onKeyDown}>
      {picker?.tools && entries.options && createPortal(<div className="flex items-center pr-1">{entries.options}</div>, picker.tools)}
      {hasBar && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pb-3">
          {ownSearch && <TokenFilterInput {...filter.inputProps} quiet inputRef={search} placeholder="Search recipes, or #tag…" className="min-w-56 flex-1" />}
          {ownOptions && <div className="flex shrink-0 items-center">{ownOptions}</div>}
        </div>
      )}

      <div className={cn('flex flex-col gap-4', picker && 'px-3 pb-3')}>
        {starts.length > 0 && (
          <section className="flex flex-col gap-2">
            <GroupHeading label="Start empty" />
            <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-2">
              {starts.map((s) => (
                <StudioStartTile key={s.id} name={s.name} description={s.description} icon={s.icon} badge={s.badge} disabled={busy} onPick={() => void run(s.create)} />
              ))}
            </div>
          </section>
        )}

        {!hasRecipes ? null : groups.length === 0 ? (
          <EmptyState title="No recipes match">Clear the search or a #tag.</EmptyState>
        ) : (
          groups.map(([category, recipes]) => (
            <section key={category || 'recipes'} className="flex flex-col gap-2">
              {category && <GroupHeading label={category} count={recipes.length} />}
              <div className={CARD_GRID}>
                {recipes.map((r) => (
                  <StudioRecipeCard
                    key={r.id}
                    name={r.name}
                    description={r.description}
                    badge={r.badge}
                    thumb={r.thumb}
                    icon={r.icon}
                    tags={r.tags}
                    properties={r.properties}
                    nameOf={nameOf}
                    disabled={busy}
                    onPick={() => void pick(r.id)}
                    onMenu={(e) => openMenu(e, r.name, menuFor(r))}
                    onTag={filter.addTag}
                  />
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  )
}
