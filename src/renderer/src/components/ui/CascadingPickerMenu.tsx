import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronRight, Search, X } from 'lucide-react'
import { cn } from '../../lib/cn'

export interface CascadingPickerItem {
  id: string
  /** What picking it gives `onPick`, when one choice is listed under several groups (each with its own `id`). Defaults to `id`. */
  value?: string
  label: string
  description?: string
  group: string
  groupOrder?: number
  subgroup?: string
  tone?: string
  icon?: ReactNode
  keywords?: string
  /** A few words beside the label (where the choice would go). */
  note?: string
  /** Lower is listed first within its subgroup, and among equally good matches of a search. Default 0. */
  rank?: number
}

const byRank = (a: CascadingPickerItem, b: CascadingPickerItem): number => {
  const [x, y] = [a.rank ?? 0, b.rank ?? 0]
  return x === y ? 0 : x - y
}

const pickOf = (item: CascadingPickerItem): string => item.value ?? item.id

interface SubBucket {
  name: string
  items: CascadingPickerItem[]
}

interface GroupBucket {
  name: string
  order: number
  tone?: string
  total: number
  subcategories: SubBucket[]
  flat: CascadingPickerItem[]
}

function buildBuckets(items: readonly CascadingPickerItem[]): GroupBucket[] {
  const byGroup = new Map<string, { order: number; tone?: string; subs: Map<string, CascadingPickerItem[]> }>()
  for (const item of items) {
    const g = item.group.trim() || 'General'
    const sg = item.subgroup?.trim() || ''
    let entry = byGroup.get(g)
    if (!entry) {
      entry = { order: item.groupOrder ?? 999, tone: item.tone, subs: new Map() }
      byGroup.set(g, entry)
    } else if ((item.groupOrder ?? 999) < entry.order) {
      entry.order = item.groupOrder ?? 999
    }
    const list = entry.subs.get(sg) ?? []
    list.push(item)
    entry.subs.set(sg, list)
  }
  const out: GroupBucket[] = []
  for (const [name, entry] of byGroup.entries()) {
    const subcategories: SubBucket[] = []
    const flat: CascadingPickerItem[] = []
    for (const [subName, unsorted] of entry.subs.entries()) {
      const subItems = [...unsorted].sort(byRank)
      subcategories.push({ name: subName, items: subItems })
      flat.push(...subItems)
    }
    out.push({ name, order: entry.order, tone: entry.tone, total: flat.length, subcategories, flat })
  }
  out.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
  return out
}

function scoreItem(item: CascadingPickerItem, q: string): number {
  const label = item.label.toLowerCase()
  if (label === q) return 100
  if (label.startsWith(q)) return 80
  if (label.includes(q)) return 60
  if (item.subgroup?.toLowerCase().includes(q)) return 40
  if (item.group.toLowerCase().includes(q)) return 30
  if (item.id.toLowerCase().includes(q)) return 25
  if (item.keywords?.toLowerCase().includes(q)) return 20
  if (item.description?.toLowerCase().includes(q)) return 15
  return 0
}

function PickerLabel({ item }: { item: CascadingPickerItem }) {
  return (
    <span className="flex min-w-0 items-baseline gap-1.5 font-ui">
      <span className="truncate text-[12px] font-semibold text-ink">{item.label}</span>
      {item.note && <span className="min-w-0 shrink truncate text-[10.5px] text-accent">{item.note}</span>}
    </span>
  )
}

/**
 * Reusable cascading hierarchical + auto-focused searchable picker menu (modeled on NodeSpawnMenu).
 * - Instant ranked search when typing (`Enter` picks highlighted item).
 * - Compact category list cascading into a side flyout on hover / `ArrowRight` when multiple groups exist.
 * - Viewport-clamped max-height with smooth scrolling and automatic left/right flyout flipping.
 */
export function CascadingPickerMenu({
  title = 'Add',
  placeholder = 'Type to search…',
  emptyText = 'No matches.',
  items,
  headerExtra,
  resetKey,
  flipLeft: flipLeftOverride,
  onPick,
  onClose,
  maxHeight = 380,
  className
}: {
  title?: string
  placeholder?: string
  emptyText?: string
  items: readonly CascadingPickerItem[]
  headerExtra?: ReactNode
  resetKey?: unknown
  flipLeft?: boolean
  onPick: (id: string) => void
  onClose: () => void
  maxHeight?: number
  className?: string
}) {
  const [query, setQuery] = useState('')
  const [activeGroupIdx, setActiveGroupIdx] = useState(0)
  const [flyoutOpen, setFlyoutOpen] = useState(false)
  const [activeItemIdx, setActiveItemIdx] = useState(0)
  const [flipLeft, setFlipLeft] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const buckets = useMemo(() => buildBuckets(items), [items])
  const singleGroup = buckets.length <= 1

  const searchMatches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return items
      .map((item) => ({ item, score: scoreItem(item, q) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || byRank(a.item, b.item) || a.item.label.localeCompare(b.item.label))
      .map((x) => x.item)
      .filter((item, i, all) => all.findIndex((other) => pickOf(other) === pickOf(item)) === i)
  }, [items, query])

  const refreshFlip = () => {
    if (flipLeftOverride !== undefined) return
    const rect = rootRef.current?.getBoundingClientRect()
    if (rect) {
      setFlipLeft(rect.right + 312 > window.innerWidth - 8)
    }
  }

  useEffect(() => {
    setQuery('')
    setActiveGroupIdx(0)
    setActiveItemIdx(0)
    setFlyoutOpen(false)
    let cancelled = false
    const focus = () => {
      if (!cancelled) inputRef.current?.focus({ preventScroll: true })
    }
    focus()
    const raf = requestAnimationFrame(() => {
      focus()
      requestAnimationFrame(() => {
        focus()
        if (!cancelled) refreshFlip()
      })
    })
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
    }
  }, [resetKey, flipLeftOverride])

  const effectiveFlipLeft = flipLeftOverride ?? flipLeft

  useEffect(() => {
    setActiveItemIdx(0)
  }, [query, activeGroupIdx])

  const isSearching = query.trim().length > 0
  const activeBucket = buckets[activeGroupIdx] ?? buckets[0] ?? null
  const flatList = isSearching ? searchMatches : singleGroup ? (buckets[0]?.flat ?? []) : []

  const menuW = isSearching || singleGroup ? 320 : 236
  const flyoutW = 304

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onClose()
      return
    }
    if (isSearching || singleGroup) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActiveItemIdx((i) => (flatList.length ? (i + 1) % flatList.length : 0))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActiveItemIdx((i) => (flatList.length ? (i - 1 + flatList.length) % flatList.length : 0))
      } else if (e.key === 'Enter' && flatList[activeItemIdx]) {
        e.preventDefault()
        onPick(pickOf(flatList[activeItemIdx]))
      }
      return
    }

    if (flyoutOpen && activeBucket) {
      const flat = activeBucket.flat
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        setFlyoutOpen(false)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActiveItemIdx((i) => (flat.length ? (i + 1) % flat.length : 0))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActiveItemIdx((i) => (flat.length ? (i - 1 + flat.length) % flat.length : 0))
      } else if (e.key === 'Enter' && flat[activeItemIdx]) {
        e.preventDefault()
        onPick(pickOf(flat[activeItemIdx]))
      }
      return
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveGroupIdx((i) => (buckets.length ? (i + 1) % buckets.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveGroupIdx((i) => (buckets.length ? (i - 1 + buckets.length) % buckets.length : 0))
    } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
      if (activeBucket) {
        e.preventDefault()
        setFlyoutOpen(true)
        setActiveItemIdx(0)
      }
    }
  }

  return (
    <div
      ref={rootRef}
      onKeyDown={handleKeyDown}
      onWheel={(e) => e.stopPropagation()}
      className={cn('relative flex items-start', className)}
    >
      {/* Primary Column */}
      <div
        style={{ width: menuW, maxHeight }}
        className="shell-slate flex flex-col overflow-hidden border border-accent/55 shadow-panel"
      >
        <div className="flex shrink-0 flex-col gap-1.5 border-b border-line/40 tone-well-80 p-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[9.5px] font-bold caps-8 text-accent">{title}</span>
            <button type="button" onClick={onClose} title="Close" className="text-faint hover:text-ink cursor-pointer">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-faint" />
            <input
              ref={inputRef}
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              className="h-7 w-full border border-line/60 tone-panel-90 pl-7 pr-6 font-ui text-[11.5px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  inputRef.current?.focus()
                }}
                title="Clear search"
                className="absolute right-1.5 text-faint hover:text-ink cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
          {headerExtra}
        </div>

        {isSearching || singleGroup ? (
          <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-1.5">
            {flatList.length > 0 ? (
              flatList.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveItemIdx(idx)}
                  onClick={() => onPick(pickOf(item))}
                  style={{ ['--tone' as string]: item.tone ?? 'var(--color-accent)' }}
                  className={cn(
                    'flex w-full items-start gap-2 border-l-2 border-l-[var(--tone)] px-2 py-1.5 text-left transition-colors cursor-pointer',
                    idx === activeItemIdx ? 'bg-accent/18 text-ink' : 'text-ink/90 hover:bg-ink/5'
                  )}
                >
                  {item.icon && <span className="mt-0.5 shrink-0 text-[var(--tone)]">{item.icon}</span>}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex items-center justify-between gap-2">
                      <PickerLabel item={item} />
                      {!singleGroup && (
                        <span className="shrink-0 font-ui text-[9.5px] text-faint">{item.group}</span>
                      )}
                    </span>
                    {item.description && (
                      <span className="line-clamp-2 text-[10.5px] leading-snug text-dim">{item.description}</span>
                    )}
                  </span>
                </button>
              ))
            ) : (
              <div className="py-5 text-center text-[11.5px] text-faint">{emptyText}</div>
            )}
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-1.5">
            {buckets.map((bucket, idx) => {
              const active = idx === activeGroupIdx && flyoutOpen
              const highlighted = idx === activeGroupIdx
              return (
                <button
                  key={bucket.name}
                  type="button"
                  onMouseEnter={() => {
                    refreshFlip()
                    setActiveGroupIdx(idx)
                    setFlyoutOpen(true)
                  }}
                  onClick={() => {
                    refreshFlip()
                    setActiveGroupIdx(idx)
                    setFlyoutOpen(true)
                  }}
                  style={{ ['--tone' as string]: bucket.tone ?? 'var(--color-accent)' }}
                  className={cn(
                    'flex items-center justify-between gap-2 border-l-2 px-2.5 py-2 text-left transition-colors cursor-pointer',
                    active
                      ? 'border-l-[var(--tone)] bg-accent/20 text-ink'
                      : highlighted
                        ? 'border-l-[var(--tone)] bg-ink/8 text-ink'
                        : 'border-l-transparent text-ink/85 hover:bg-ink/5'
                  )}
                >
                  <span className="truncate font-ui text-[12px] font-semibold">{bucket.name}</span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <span className="font-data text-[10px] text-faint">{bucket.total}</span>
                    <ChevronRight className={cn('h-3.5 w-3.5', active ? 'text-accent' : 'text-dim')} />
                  </span>
                </button>
              )
            })}
            <div className="mt-1 border-t border-line/30 px-2 pt-1.5 font-ui text-[9.5px] text-faint">
              Hover a category or type to filter · Enter to add
            </div>
          </div>
        )}
      </div>

      {/* Cascading Flyout Column (zero-gap bridge so moving pointer into submenu never drops hover) */}
      {!isSearching && !singleGroup && flyoutOpen && activeBucket && (
        <div
          style={effectiveFlipLeft ? { right: menuW } : { left: menuW }}
          className={cn('absolute top-0 z-10', effectiveFlipLeft ? 'pr-1' : 'pl-1')}
        >
        <div
          style={{ width: flyoutW, maxHeight }}
          className="shell-slate flex flex-col overflow-hidden border border-accent/55 shadow-panel"
        >
          <div className="flex shrink-0 items-center justify-between border-b border-line/40 tone-well-80 px-2.5 py-1.5">
            <span className="font-label text-[9.5px] font-bold caps-10 text-accent">{activeBucket.name}</span>
            <span className="font-data text-[9.5px] text-faint">{activeBucket.total}</span>
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-1.5">
            {activeBucket.subcategories.map((sub) => (
              <div key={sub.name || '_default'} className="flex flex-col gap-0.5">
                {sub.name && (
                  <div className="px-1.5 pt-0.5 font-label text-[9px] font-bold caps-12 text-faint">{sub.name}</div>
                )}
                {sub.items.map((item) => {
                  const flatIdx = activeBucket.flat.indexOf(item)
                  const focused = flatIdx === activeItemIdx
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveItemIdx(flatIdx)}
                      onClick={() => onPick(pickOf(item))}
                      style={{ ['--tone' as string]: item.tone ?? activeBucket.tone ?? 'var(--color-accent)' }}
                      className={cn(
                        'flex items-start gap-2 border-l-2 border-l-[var(--tone)] px-2 py-1.5 text-left transition-colors cursor-pointer',
                        focused ? 'bg-accent/18 text-ink' : 'text-ink/90 hover:bg-ink/5'
                      )}
                    >
                      {item.icon && <span className="mt-0.5 shrink-0 text-[var(--tone)]">{item.icon}</span>}
                      <span className="flex min-w-0 flex-1 flex-col">
                        <PickerLabel item={item} />
                        {item.description && (
                          <span className="line-clamp-2 text-[10.5px] leading-snug text-dim">{item.description}</span>
                        )}
                      </span>
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
        </div>
      )}
    </div>
  )
}
