import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Plus } from 'lucide-react'
import { failed } from '../../lib/notify'
import { useSlashFocus } from '../../lib/useSlashFocus'
import { EmptyState, TokenFilterInput, openMenu, type MenuItem } from '../ui'
import { StudioRecipeCard } from './StudioRecipeCard'
import type { StudioNewEntries, StudioRecipe } from './studioTypes'
import { useStudioFilter, useStudioQuery, type StudioQuery } from './useStudioFilter'

function groupByCategory(recipes: readonly StudioRecipe[]): [string, StudioRecipe[]][] {
  const groups = new Map<string, StudioRecipe[]>()
  for (const r of recipes) {
    const key = r.category ?? ''
    groups.set(key, [...(groups.get(key) ?? []), r])
  }
  return [...groups]
}

/** Starts, then recipes grouped by category, with search and `#tag` filters (its own box, or the page's `query`). Picking one creates it. */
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
  const own = useStudioQuery()
  const filter = useStudioFilter(entries.recipes, query ?? own)
  const [busy, setBusy] = useState(false)
  const search = useRef<HTMLInputElement>(null)
  useSlashFocus(search, slashFocus)
  useEffect(() => {
    if (autoFocus) search.current?.focus()
  }, [autoFocus])

  const groups = useMemo(() => groupByCategory(filter.shown), [filter.shown])
  const starts = filter.filtering ? [] : entries.starts
  const hasRecipes = entries.recipes.length > 0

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
    { label: 'Create', icon: <Plus className="h-3.5 w-3.5" />, onSelect: () => void pick(r.id) },
    ...(entries.recipeMenu?.(r) ?? [])
  ]

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || e.defaultPrevented || !(e.target instanceof HTMLInputElement)) return
    const start = starts[0]
    const recipe = filter.shown[0]
    if (!start && !recipe) return
    e.preventDefault()
    void (start ? run(start.create) : pick(recipe.id))
  }

  return (
    <div className="flex flex-col gap-3" onKeyDown={onKeyDown}>
      {((hasRecipes && !query) || entries.options) && (
        <div className="flex flex-wrap items-center gap-2">
          {hasRecipes && !query && <TokenFilterInput {...filter.inputProps} inputRef={search} placeholder="Search recipes, or #tag…" className="min-w-56 flex-1" />}
          {entries.options}
        </div>
      )}

      {starts.length > 0 && (
        <div className="grid grid-cols-1 gap-3 tablet:grid-cols-2 lg:grid-cols-3">
          {starts.map((s) => (
            <StudioRecipeCard key={s.id} name={s.name} description={s.description} icon={s.icon} badge={s.badge} disabled={busy} onPick={() => void run(s.create)} />
          ))}
        </div>
      )}

      {!hasRecipes ? null : groups.length === 0 ? (
        <EmptyState title="No recipes match">Clear the search or a #tag.</EmptyState>
      ) : (
        groups.map(([category, recipes]) => (
          <section key={category || 'recipes'} className="flex flex-col gap-2">
            {category && (
              <div className="flex items-center gap-2 font-label text-[10px] font-bold caps-12 text-accent">
                {category}
                <span className="h-px flex-1 bg-line/40" aria-hidden />
                <span className="font-data text-faint">{recipes.length}</span>
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 tablet:grid-cols-2 lg:grid-cols-3">
              {recipes.map((r) => (
                <StudioRecipeCard
                  key={r.id}
                  name={r.name}
                  description={r.description}
                  badge={r.badge}
                  thumb={r.thumb}
                  icon={r.icon}
                  tags={r.tags}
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
  )
}
