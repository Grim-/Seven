import { useMemo, useState } from 'react'
import { Copy, Repeat, Sparkles, Trash2 } from 'lucide-react'
import { vfxNodeRegistry } from '@shared/extensions/vfx/nodes'
import { inlineKey } from '@shared/graphTypes'
import type { VfxGraph } from '@shared/vfxGraphs'
import { cn } from '../../lib/cn'
import { openMenu, SearchBar, ToggleChips, type MenuItem } from '../ui'

export interface VfxGalleryItem {
  id: string
  name: string
  category: string
  space: string
  description: string
  looping: boolean
  builtin: boolean
  graph: VfxGraph
}

const TOKEN_VAR: Record<string, string> = {
  accent: 'var(--color-accent)',
  'accent-soft': 'var(--color-accent)',
  alert: 'var(--color-alert)',
  ok: 'var(--color-ok)',
  ink: 'var(--color-ink)',
  dim: 'var(--color-dim)',
  cyan: 'var(--color-tint-cyan)',
  amber: 'var(--color-tint-amber)',
  purple: 'var(--color-tint-purple)',
  bg: 'var(--color-bg)'
}

/** Extracts up to 5 distinct semantic theme colors from a VFX graph's nodes for a visual swatch preview. */
export function vfxPaletteOf(graph: VfxGraph): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  const push = (raw: unknown) => {
    if (typeof raw !== 'string' || !raw) return
    const css = TOKEN_VAR[raw] ?? (raw.startsWith('#') ? raw : null)
    if (!css || seen.has(css) || out.length >= 5) return
    seen.add(css)
    out.push(css)
  }
  for (const node of graph.nodes) {
    push(node.params[inlineKey('color')])
    push(node.params[inlineKey('ribbonColor')])
    push(node.params[inlineKey('lightColor')])
    const stops = node.params[inlineKey('colorStops')]
    if (Array.isArray(stops)) {
      for (const s of stops) {
        if (s && typeof s === 'object') push((s as { color?: unknown }).color)
      }
    }
  }
  return out.length ? out : ['var(--color-accent)']
}

/** Counts non-entry nodes in a VFX graph. */
export function vfxNodeCountOf(graph: VfxGraph): number {
  return graph.nodes.filter((n) => !vfxNodeRegistry.get(n.kind)?.isEntry).length
}

function VfxRecipeCard({
  item,
  active,
  onPick,
  onCopyDsl,
  onDelete
}: {
  item: VfxGalleryItem
  active: boolean
  onPick: (item: VfxGalleryItem) => void
  onCopyDsl: (item: VfxGalleryItem) => void
  onDelete?: (id: string) => void
}) {
  const colors = useMemo(() => vfxPaletteOf(item.graph), [item.graph])
  const layerCount = useMemo(() => vfxNodeCountOf(item.graph), [item.graph])

  const menu = (): MenuItem[] => [
    { label: 'Load recipe', onSelect: () => onPick(item) },
    { label: 'Copy .vfxrecipe', icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => onCopyDsl(item) },
    ...(!item.builtin && onDelete
      ? [{ label: 'Delete saved prefab', icon: <Trash2 className="h-3.5 w-3.5" />, danger: true, onSelect: () => onDelete(item.id) }]
      : [])
  ]

  return (
    <button
      type="button"
      onClick={() => onPick(item)}
      onContextMenu={(e) => openMenu(e, item.name, menu())}
      title={item.description || item.name}
      className={cn(
        'group flex flex-col overflow-hidden border text-left transition-colors cursor-pointer',
        active ? 'border-accent bg-accent/12' : 'border-line/45 tone-well-70 hover:border-line hover:tone-panel-80'
      )}
    >
      {/* Visual header swatch band */}
      <div className="relative flex h-12 w-full flex-col justify-between overflow-hidden border-b border-line/35 bg-bg p-1.5">
        <div className="flex items-center justify-between gap-1">
          <span className="border border-line/40 tone-panel-85 px-1 py-0.5 font-label text-[8.5px] caps-8 text-dim">
            {item.category}
          </span>
          <div className="flex items-center gap-1">
            {item.looping && (
              <span title="Looping" className="inline-flex items-center border border-tint-cyan/45 bg-tint-cyan/15 px-1 py-0.5 font-label text-[8px] text-tint-cyan">
                <Repeat className="h-2.5 w-2.5" />
              </span>
            )}
            <span className="font-data text-[8.5px] text-faint">{item.space}</span>
          </div>
        </div>
        {/* Color palette ribbon */}
        <div className="flex h-2 w-full overflow-hidden border border-line/30">
          {colors.map((c, idx) => (
            <span key={idx} className="flex-1" style={{ backgroundColor: c }} />
          ))}
        </div>
      </div>

      {/* Title & concise count */}
      <div className="flex items-center justify-between gap-1 px-1.5 py-1">
        <span className={cn('truncate font-ui text-[10.5px] font-medium', active ? 'text-accent' : 'text-ink')}>{item.name}</span>
        <span className="shrink-0 font-data text-[9px] text-faint">{layerCount}</span>
      </div>
    </button>
  )
}

export function VfxRecipeGallery({
  items,
  activeId,
  onPick,
  onCopyDsl,
  onDelete
}: {
  items: readonly VfxGalleryItem[]
  activeId: string
  onPick: (item: VfxGalleryItem) => void
  onCopyDsl: (item: VfxGalleryItem) => void
  onDelete?: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<string>('All')

  const categories = useMemo(() => {
    const set = new Set<string>(['All'])
    for (const r of items) set.add(r.builtin ? r.category : 'Saved')
    return [...set]
  }, [items])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items.filter((r) => {
      if (category === 'Saved' && r.builtin) return false
      if (category !== 'All' && category !== 'Saved' && (!r.builtin || r.category !== category)) return false
      if (!q) return true
      return (
        r.name.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.space.toLowerCase().includes(q)
      )
    })
  }, [items, query, category])

  return (
    <div className="flex flex-col gap-2">
      <SearchBar
        value={query}
        onChange={setQuery}
        placeholder="Search VFX recipes…"
      />
      <ToggleChips
        value={[category]}
        onChange={(next) => {
          const picked = next.find((x) => x !== category) ?? 'All'
          setCategory(picked)
        }}
        options={categories.map((c) => ({ value: c, label: c }))}
      />
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-1 py-6 text-center text-dim">
          <Sparkles className="h-4 w-4 opacity-50" />
          <span className="font-ui text-[11px]">No matching VFX recipes</span>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-1.5">
          {filtered.map((item) => (
            <VfxRecipeCard
              key={`${item.builtin ? 'b' : 's'}:${item.id}`}
              item={item}
              active={item.id === activeId}
              onPick={onPick}
              onCopyDsl={onCopyDsl}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </div>
  )
}
