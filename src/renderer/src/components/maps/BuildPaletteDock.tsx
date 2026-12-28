import { useMemo, useState, type ReactNode } from 'react'
import { Search, X } from 'lucide-react'
import { cn } from '../../lib/cn'

export type PaletteDockHeight = 'collapsed' | 'compact' | 'expanded'

export interface BuildPaletteCategory {
  id: string
  label: string
  icon: ReactNode
  count?: number
  subFilters?: string[]
}

export interface BuildPaletteItem {
  id: string
  label: string
  subFilter?: string
  /** The heading it sits under in the palette (its tileset, say); items with none sit together with no heading. */
  group?: string
  badge?: string
  description?: string
  active?: boolean
  /** Visual thumbnail rendered inside the fixed-square card (sprite, portrait, sliced tile canvas, or icon). */
  art: ReactNode
  /** Larger art shown in the Sims-style floating hover preview card (falls back to `art`). */
  previewArt?: ReactNode
  onPick: () => void
}

interface BuildPaletteDockProps {
  storageKey: string
  title: string
  categories: readonly BuildPaletteCategory[]
  activeCategory: string
  onSelectCategory: (id: string) => void
  items: readonly BuildPaletteItem[]
  /** Optional contextual brush/placement controls rendered cleanly in the catalog header bar. */
  controls?: ReactNode
  /** Optional trailing action button (e.g. "+ Custom Image" or "Auto-Seed Land"). */
  trailing?: ReactNode
  emptyMessage?: string
  /** External controlled height toggle hook if a toolbar button opens/expands the catalog. */
  height?: PaletteDockHeight
  onHeightChange?: (h: PaletteDockHeight) => void
}

/**
 * Sims 4 Expandable Build/Buy–style Bottom Visual Catalog Palette for Seven's Map Editors.
 * - Docked along the bottom of the map viewport with 3 height modes: `collapsed`, `compact` (2 rows), and `expanded` (5 rows).
 * - Left icon category rail + top sub-filter chips & brush controls + strictly fixed-square `72×72` visual tile grid.
 * - Floating Hover Preview Card right above the catalog showing enlarged artwork, title, badge, and description.
 */
export function BuildPaletteDock({
  categories,
  activeCategory,
  onSelectCategory,
  items,
  controls,
  trailing,
  emptyMessage = 'No visual items in this category yet.'
}: BuildPaletteDockProps) {
  const [subFilter, setSubFilter] = useState<string>('All')
  const [query, setQuery] = useState('')
  const [hovered, setHovered] = useState<BuildPaletteItem | null>(null)

  const currentCat = categories.find((c) => c.id === activeCategory) ?? categories[0]
  const subFilters = currentCat?.subFilters ?? []
  const effectiveSub = subFilters.includes(subFilter) ? subFilter : 'All'

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items.filter((item) => {
      if (effectiveSub !== 'All' && item.subFilter !== effectiveSub) return false
      if (!q) return true
      return (
        item.label.toLowerCase().includes(q) ||
        (item.badge?.toLowerCase().includes(q) ?? false) ||
        (item.description?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [items, effectiveSub, query])

  const cycleCategory = (id: string) => {
    onSelectCategory(id)
    setSubFilter('All')
    setQuery('')
  }

  return (
    <div
      className="relative flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden tone-panel-95 select-none"
      onMouseLeave={() => setHovered(null)}
    >
      {/* Sims-style Floating Hover Preview Card positioned cleanly inside the catalog bounds */}
      {hovered && (
        <div className="pointer-events-none absolute bottom-2 right-2 z-40 shell-slate flex w-72 max-w-[calc(100%-1rem)] items-center gap-3 border-l-2 border-l-accent p-2.5 shadow-2xl">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden border border-line/60 tone-well-80 p-1">
            {hovered.previewArt ?? hovered.art}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-display text-[13px] font-bold text-ink">{hovered.label}</span>
              {hovered.badge && (
                <span className="shrink-0 border border-accent/45 bg-accent/12 px-1 font-data text-[9px] font-bold caps text-accent">
                  {hovered.badge}
                </span>
              )}
            </div>
            {hovered.description && (
              <p className="line-clamp-2 text-[11px] leading-snug text-dim">{hovered.description}</p>
            )}
          </div>
        </div>
      )}

      {/* Top Catalog Header Strip: Sub-filters + Active Brush Controls + Search */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/45 tone-well-60 px-2.5 py-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {subFilters.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              {['All', ...subFilters].map((sf) => (
                <button
                  key={sf}
                  type="button"
                  onClick={() => setSubFilter(sf)}
                  className={cn(
                    'border px-2 py-0.5 font-label text-[9.5px] font-bold caps-5 transition-colors cursor-pointer',
                    effectiveSub === sf
                      ? 'border-accent bg-accent/18 text-ink'
                      : 'border-line/40 tone-panel-50 text-dim hover:text-ink'
                  )}
                >
                  {sf}
                </button>
              ))}
            </div>
          )}

          {controls && (
            <div className={cn('flex items-center gap-1.5', subFilters.length > 0 && 'border-l border-line/45 pl-2')}>
              {controls}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {trailing}

          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2 h-3 w-3 text-faint" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter…"
              className="h-6 w-32 border border-line/55 tone-panel-80 pl-6 pr-5 font-ui text-[11px] text-ink placeholder:text-faint focus:w-44 focus:border-accent focus:outline-none transition-all"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-1 text-faint hover:text-ink cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Split Body: Left Visual Category Rail + Fixed-Square Image Grid */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Category Rail */}
        <div className="flex w-[124px] min-h-0 shrink-0 flex-col border-r border-line/45 tone-well-50 overflow-y-auto py-1">
          {categories.map((cat) => {
            const active = cat.id === activeCategory
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => cycleCategory(cat.id)}
                className={cn(
                  'flex items-center justify-between gap-1.5 border-l-2 px-2.5 py-2 text-left transition-colors cursor-pointer',
                  active
                    ? 'border-l-accent bg-accent/15 text-ink'
                    : 'border-l-transparent text-dim hover:bg-ink/[0.04] hover:text-ink'
                )}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className={cn('flex h-3.5 w-3.5 shrink-0 items-center justify-center [&>svg]:h-3.5 [&>svg]:w-3.5', active ? 'text-accent' : 'text-faint')}>
                    {cat.icon}
                  </span>
                  <span className="truncate font-ui text-[11.5px] font-semibold">{cat.label}</span>
                </span>
                {cat.count !== undefined && (
                  <span className="shrink-0 font-data text-[9.5px] text-faint">{cat.count}</span>
                )}
              </button>
            )
          })}
        </div>

        {/* Strictly Fixed-Square Image Tile Catalog Grid */}
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {visibleItems.length === 0 ? (
            <div className="flex h-full items-center justify-center text-[11.5px] text-faint">
              {emptyMessage}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {paletteSections(visibleItems).map(([group, sectionItems]) => (
                <div key={group ?? ''} className="flex flex-col gap-1">
                  {group && <span className="font-label text-[9.5px] font-bold caps-10 text-accent">{group}</span>}
                  <PaletteGrid items={sectionItems} onHover={setHovered} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/** Items under their `group` headings, in the order groups first appear; ungrouped items form one section with no heading. */
function paletteSections(items: readonly BuildPaletteItem[]): [string | undefined, BuildPaletteItem[]][] {
  const sections = new Map<string | undefined, BuildPaletteItem[]>()
  for (const item of items) {
    const list = sections.get(item.group)
    if (list) list.push(item)
    else sections.set(item.group, [item])
  }
  return [...sections]
}

/** A fixed-square grid of palette cards. */
function PaletteGrid({ items, onHover }: { items: readonly BuildPaletteItem[]; onHover: (item: BuildPaletteItem) => void }) {
  return (
    <div className="grid gap-1.5" style={{ gridTemplateColumns: 'repeat(auto-fill, 74px)' }}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={item.onPick}
          onMouseEnter={() => onHover(item)}
          className={cn(
            'group relative flex h-[74px] w-[74px] flex-col items-center justify-between overflow-hidden border p-1 transition-all cursor-pointer',
            item.active
              ? 'border-accent bg-accent/18 ring-1 ring-accent shadow-md'
              : 'border-line/55 tone-well-70 hover:-translate-y-0.5 hover:border-accent/70 hover:tone-panel-80'
          )}
        >
          <div className="flex h-[48px] w-[48px] shrink-0 items-center justify-center overflow-hidden">
            {item.art}
          </div>
          <span className="w-full truncate text-center font-ui text-[9.5px] font-semibold leading-tight text-ink">
            {item.label}
          </span>
          {item.badge && (
            <span className="pointer-events-none absolute right-0.5 top-0.5 border border-line/50 bg-bg/85 px-1 font-data text-[8px] font-bold text-accent">
              {item.badge}
            </span>
          )}
        </button>
      ))}
    </div>
  )
}
