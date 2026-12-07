import { useMemo, useState } from 'react'
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react'
import { ITEM_TEMPLATES } from '@shared/game/defs'
import { GameArtTile } from '../../../../game/ui/GameArtTile'
import { cn } from '../../../../lib/cn'
import { useGameCatalog } from '../../../game/useGameCatalog'
import type { BrowseOption } from '../../../ui'

interface ResolvedItemCard {
  id: string
  name: string
  image?: string | null
  description?: string
  group?: string
}

function useResolvedItemCards(options: readonly BrowseOption[]): ResolvedItemCard[] {
  const catalog = useGameCatalog()
  return useMemo(() => {
    const byId = new Map<string, ResolvedItemCard>()
    if (catalog?.templates) {
      for (const [id, raw] of Object.entries(catalog.templates(ITEM_TEMPLATES))) {
        const tpl = catalog.entity(ITEM_TEMPLATES, id)
        const imgComp = tpl?.components.find((c) => typeof c.image === 'string' && c.image.trim())
        const image =
          (typeof raw.image === 'string' && raw.image.trim()) ||
          (typeof imgComp?.image === 'string' && imgComp.image.trim()) ||
          null
        const rawTags = Array.isArray(raw.tags) ? raw.tags.map(String) : []
        byId.set(id, {
          id,
          name: tpl?.name || (typeof raw.name === 'string' && raw.name.trim()) || id,
          image,
          description: tpl?.description || (typeof raw.description === 'string' ? raw.description : ''),
          group: rawTags[0] || 'Catalog Item'
        })
      }
    }
    for (const opt of options) {
      if (!opt.value || byId.has(opt.value)) continue
      byId.set(opt.value, { id: opt.value, name: opt.label, group: opt.group })
    }
    return [...byId.values()]
  }, [catalog, options])
}

/**
 * First-class illustrated Item Picker backed by Seven's `GameArtTile` and game catalog.
 * Replaces `<BrowsePick>` for items in `item_spotlight`, `grant_reward`, `char_inventory`, and `has_component`.
 */
export function VisualItemPicker({
  value,
  onChange,
  options = [],
  clearable = true,
  placeholder = 'Pick a Catalog Item…'
}: {
  value: string | null | undefined
  onChange: (next: string) => void
  options?: readonly BrowseOption[]
  clearable?: boolean
  placeholder?: string
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const items = useResolvedItemCards(options)
  const cur = (value ?? '').trim()
  const active = items.find((i) => i.id === cur)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items
    return items.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.id.toLowerCase().includes(q) ||
        (i.description ?? '').toLowerCase().includes(q)
    )
  }, [items, query])

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2 border border-line/55 tone-panel-75 p-1.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
        >
          <GameArtTile
            image={active?.image}
            label={active?.name || cur || '?'}
            category="item"
            size="xs"
          />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className={cn('truncate font-display text-[11.5px] font-bold', cur ? 'text-ink' : 'text-faint')}>
              {active?.name ?? (cur || placeholder)}
            </span>
            {active?.description && (
              <span className="line-clamp-1 font-ui text-[9.5px] text-dim">{active.description}</span>
            )}
          </div>
          <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 text-dim transition-transform', open && 'rotate-180 text-accent')} />
        </button>
        {clearable && cur && (
          <button
            type="button"
            title="Clear item"
            onClick={() => onChange('')}
            className="flex h-6 w-6 shrink-0 items-center justify-center text-dim hover:text-alert cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="flex flex-col gap-2 border border-accent/40 tone-well-70 p-2">
          {items.length > 6 && (
            <div className="flex items-center gap-1.5 border border-line/50 tone-panel-80 px-2 py-1">
              <Search className="h-3 w-3 shrink-0 text-dim" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search items…"
                className="w-full bg-transparent font-ui text-[11px] text-ink placeholder:text-faint focus:outline-none"
              />
              {query && (
                <button type="button" onClick={() => setQuery('')} className="text-dim hover:text-ink cursor-pointer">
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}

          {filtered.length === 0 ? (
            <p className="py-2 text-center font-ui text-[10.5px] text-faint">No matching items found.</p>
          ) : (
            <div className="grid max-h-52 grid-cols-3 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-4">
              {filtered.map((item) => {
                const picked = cur === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={item.description || item.name}
                    onClick={() => {
                      onChange(item.id)
                      setOpen(false)
                    }}
                    className={cn(
                      'relative flex flex-col items-center gap-1 border p-1.5 text-center transition-colors cursor-pointer',
                      picked ? 'border-accent bg-accent/15' : 'border-line/45 tone-panel-80 hover:border-accent'
                    )}
                  >
                    {picked && (
                      <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center bg-accent text-on-accent">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                    <GameArtTile image={item.image} label={item.name} category="item" size="sm" />
                    <span className="line-clamp-1 w-full font-ui text-[10px] font-semibold text-ink">{item.name}</span>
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

/**
 * Multi-item illustrated stock picker (`open_shop` etc.) using `GameArtTile` cards.
 */
export function VisualMultiItemPicker({
  values,
  onChange,
  options = []
}: {
  values: readonly string[]
  onChange: (next: string[]) => void
  options?: readonly BrowseOption[]
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const items = useResolvedItemCards(options)
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items
    return items.filter((i) => i.name.toLowerCase().includes(q) || i.id.toLowerCase().includes(q))
  }, [items, query])

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {values.map((id, idx) => {
          const item = byId.get(id)
          return (
            <span
              key={`${id}-${idx}`}
              className="inline-flex items-center gap-1.5 border border-line/55 tone-panel-80 p-1 pr-1.5"
            >
              <GameArtTile image={item?.image} label={item?.name || id} category="item" size="xs" />
              <span className="font-ui text-[10.5px] font-semibold text-ink">{item?.name ?? id}</span>
              <button
                type="button"
                title="Remove item"
                onClick={() => onChange(values.filter((_, i) => i !== idx))}
                className="text-dim hover:text-alert cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )
        })}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex h-7 items-center gap-1 border border-accent/50 bg-accent/10 px-2 font-ui text-[10.5px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
        >
          <Plus className="h-3 w-3" />
          Add Item
        </button>
      </div>

      {open && (
        <div className="flex flex-col gap-2 border border-accent/40 tone-well-70 p-2">
          <div className="flex items-center gap-1.5 border border-line/50 tone-panel-80 px-2 py-1">
            <Search className="h-3 w-3 shrink-0 text-dim" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search items to add…"
              className="w-full bg-transparent font-ui text-[11px] text-ink placeholder:text-faint focus:outline-none"
            />
          </div>
          <div className="grid max-h-44 grid-cols-3 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-4">
            {filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange([...values, item.id])}
                className="flex flex-col items-center gap-1 border border-line/45 tone-panel-80 p-1.5 text-center hover:border-accent cursor-pointer"
              >
                <GameArtTile image={item.image} label={item.name} category="item" size="sm" />
                <span className="line-clamp-1 w-full font-ui text-[10px] font-semibold text-ink">{item.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
