import { useMemo, useState, type ReactNode } from 'react'
import { Check, ChevronDown, Compass, Layers, Search, Sparkles, X } from 'lucide-react'
import { cn } from '../../../../lib/cn'
import { useEntryPreview } from '../../../entries/entryPreview'
import { AssetMedia } from '../../../pictures/AssetMedia'
import type { BrowseOption } from '../../../ui'

function EntityThumb({
  refPrefix,
  id,
  fallbackIcon,
  size = 'sm'
}: {
  refPrefix?: string
  id: string
  fallbackIcon?: ReactNode
  size?: 'sm' | 'md'
}) {
  const link = refPrefix && id ? `@${refPrefix}:${id}` : ''
  const preview = useEntryPreview(link)
  const img = preview && !('missing' in preview) ? preview.image : null
  const dim = size === 'sm' ? 'h-7 w-10' : 'h-10 w-14'
  return (
    <div className={cn(dim, 'flex shrink-0 items-center justify-center overflow-hidden border border-line/45 bg-bg text-accent')}>
      {img ? (
        <AssetMedia id={img} className="h-full w-full object-cover" />
      ) : (
        fallbackIcon ?? <Compass className="h-3.5 w-3.5 text-dim" />
      )}
    </div>
  )
}

/**
 * Reusable visual card/tile picker for Places, Regions, Maps, Worlds, Factions,
 * Buffs, Creatures/Monsters, Loot Tables, Events, Trigger Actions, Storyboards, Decks & Repos.
 * Replaces plain `<BrowsePick>` dropdowns with thumbnail-backed searchable cards.
 */
export function VisualEntityPicker({
  value,
  onChange,
  options,
  refPrefix,
  icon,
  placeholder = 'Select…',
  allowCustom = false,
  clearable = true,
  columns = 2
}: {
  value: string | null | undefined
  onChange: (next: string) => void
  options: readonly BrowseOption[]
  /** Optional Seven link kind prefix (e.g. 'world', 'map', 'monster', 'buff', 'storyboard') to resolve preview art automatically. */
  refPrefix?: string
  icon?: ReactNode
  placeholder?: string
  allowCustom?: boolean
  clearable?: boolean
  columns?: 2 | 3
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const cur = (value ?? '').trim()
  const active = options.find((o) => o.value === cur)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q) ||
        (o.group ?? '').toLowerCase().includes(q)
    )
  }, [options, query])

  const trimmedQuery = query.trim()
  const exactMatch = options.some((o) => o.value.toLowerCase() === trimmedQuery.toLowerCase())

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2 border border-line/55 tone-panel-75 p-1.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
        >
          <EntityThumb refPrefix={refPrefix} id={cur} fallbackIcon={icon ?? <Layers className="h-3.5 w-3.5 text-accent" />} size="sm" />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className={cn('truncate font-display text-[11.5px] font-bold', cur ? 'text-ink' : 'text-faint')}>
              {active?.label ?? (cur || placeholder)}
            </span>
            {active?.group && <span className="truncate font-ui text-[9.5px] text-dim">{active.group}</span>}
          </div>
          <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 text-dim transition-transform', open && 'rotate-180 text-accent')} />
        </button>
        {clearable && cur && (
          <button
            type="button"
            title="Clear selection"
            onClick={() => onChange('')}
            className="flex h-6 w-6 shrink-0 items-center justify-center text-dim hover:text-alert cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="flex flex-col gap-2 border border-accent/40 tone-well-70 p-2">
          {(options.length > 5 || allowCustom) && (
            <div className="flex items-center gap-1.5 border border-line/50 tone-panel-80 px-2 py-1">
              <Search className="h-3 w-3 shrink-0 text-dim" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && allowCustom && trimmedQuery && !exactMatch) {
                    onChange(trimmedQuery)
                    setQuery('')
                    setOpen(false)
                  }
                }}
                placeholder={allowCustom ? 'Search or type custom ID…' : 'Search…'}
                className="w-full bg-transparent font-ui text-[11px] text-ink placeholder:text-faint focus:outline-none"
              />
              {query && (
                <button type="button" onClick={() => setQuery('')} className="text-dim hover:text-ink cursor-pointer">
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}

          {allowCustom && trimmedQuery && !exactMatch && (
            <button
              type="button"
              onClick={() => {
                onChange(trimmedQuery)
                setQuery('')
                setOpen(false)
              }}
              className="flex items-center gap-1.5 border border-tint-cyan/50 bg-tint-cyan/12 px-2 py-1 text-left font-data text-[10.5px] font-semibold text-tint-cyan hover:bg-tint-cyan/20 cursor-pointer"
            >
              <Sparkles className="h-3 w-3 shrink-0" />
              Use custom: &ldquo;{trimmedQuery}&rdquo;
            </button>
          )}

          {filtered.length === 0 ? (
            <p className="py-2 text-center font-ui text-[10.5px] text-faint">No matching options.</p>
          ) : (
            <div
              className={cn(
                'grid max-h-52 gap-1.5 overflow-y-auto pr-0.5',
                columns === 3 ? 'grid-cols-3' : 'grid-cols-2'
              )}
            >
              {filtered.map((opt) => {
                const picked = cur === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onChange(opt.value)
                      setOpen(false)
                    }}
                    className={cn(
                      'relative flex items-center gap-2 border p-1.5 text-left transition-colors cursor-pointer',
                      picked ? 'border-accent bg-accent/15' : 'border-line/45 tone-panel-80 hover:border-accent'
                    )}
                  >
                    <EntityThumb refPrefix={refPrefix} id={opt.value} fallbackIcon={icon} size="sm" />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-ui text-[10.5px] font-semibold text-ink">{opt.label}</span>
                      {opt.group && <span className="truncate font-ui text-[9px] text-faint">{opt.group}</span>}
                    </div>
                    {picked && <Check className="h-3.5 w-3.5 shrink-0 text-accent" />}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
