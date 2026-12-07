import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronRight, Plus, Search, Unlink, X } from 'lucide-react'
import { cn } from '../../lib/cn'
import type { Point2D } from '../canvasEditor'
import type { GraphNodeTemplate, GraphPortTone } from './types'

export interface QuickSpawnMenuState {
  screenX: number
  screenY: number
  worldPt: Point2D
  connectFrom?: { nodeId: string; portId: string; existingEdgeId?: string }
  /** When set, picking a node creates a brand-new dynamic output port on `nodeId` AND spawns + wires the new node! */
  addDynamicFrom?: { nodeId: string }
}

const TONE_BORDER: Record<GraphPortTone, string> = {
  default: 'border-l-dim',
  accent: 'border-l-accent',
  ok: 'border-l-ok',
  alert: 'border-l-alert',
  cyan: 'border-l-tint-cyan'
}

interface SubcategoryBucket {
  name: string
  items: GraphNodeTemplate[]
}

interface CategoryBucket {
  name: string
  total: number
  subcategories: SubcategoryBucket[]
  flat: GraphNodeTemplate[]
}

function buildCategoryTree(templates: readonly GraphNodeTemplate[]): CategoryBucket[] {
  const byGroup = new Map<string, Map<string, GraphNodeTemplate[]>>()
  for (const tpl of templates) {
    const g = tpl.group?.trim() || 'Nodes'
    const sg = tpl.subgroup?.trim() || 'General'
    let subMap = byGroup.get(g)
    if (!subMap) {
      subMap = new Map()
      byGroup.set(g, subMap)
    }
    const list = subMap.get(sg) ?? []
    list.push(tpl)
    subMap.set(sg, list)
  }
  const out: CategoryBucket[] = []
  for (const [name, subMap] of byGroup.entries()) {
    const subcategories: SubcategoryBucket[] = []
    const flat: GraphNodeTemplate[] = []
    for (const [subName, items] of subMap.entries()) {
      subcategories.push({ name: subName, items })
      flat.push(...items)
    }
    out.push({ name, total: flat.length, subcategories, flat })
  }
  return out
}

function scoreMatch(tpl: GraphNodeTemplate, q: string): number {
  const label = tpl.label.toLowerCase()
  if (label === q) return 100
  if (label.startsWith(q)) return 80
  if (label.includes(q)) return 60
  if (tpl.subgroup?.toLowerCase().includes(q)) return 40
  if (tpl.group?.toLowerCase().includes(q)) return 30
  if (tpl.kind.toLowerCase().includes(q)) return 25
  if (tpl.description?.toLowerCase().includes(q)) return 15
  return 0
}

/**
 * Cascading hierarchical + auto-focused searchable Add Node context menu (Blender / Unreal style).
 * - Search box auto-focuses reliably on every open/reposition (`requestAnimationFrame` + `autoFocus`)
 *   so right-click -> type -> Enter spawns in under a second.
 * - When search is empty, shows compact top-level categories that cascade into subcategory-grouped flyouts
 *   on hover or ArrowRight — never a giant flat 35-item wall.
 */
export function NodeSpawnMenu({
  state,
  stageRef,
  templates,
  onDisconnectExisting,
  onAddEmptyPin,
  onPick,
  onClose
}: {
  state: QuickSpawnMenuState
  stageRef: React.RefObject<HTMLDivElement | null>
  templates: readonly GraphNodeTemplate[]
  onDisconnectExisting?: () => void
  onAddEmptyPin?: () => void
  onPick: (kind: string) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [activeCategoryIdx, setActiveCategoryIdx] = useState(0)
  const [flyoutOpen, setFlyoutOpen] = useState(false)
  const [activeNodeIdx, setActiveNodeIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const categories = useMemo(() => buildCategoryTree(templates), [templates])

  const searchMatches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return templates
      .map((tpl) => ({ tpl, score: scoreMatch(tpl, q) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.tpl.label.localeCompare(b.tpl.label))
      .map((x) => x.tpl)
  }, [templates, query])

  // Reliably focus the search input after right-click/contextmenu/pointerup events settle.
  useEffect(() => {
    setQuery('')
    setActiveCategoryIdx(0)
    setActiveNodeIdx(0)
    setFlyoutOpen(false)
    let cancelled = false
    const focusInput = () => {
      if (!cancelled) inputRef.current?.focus({ preventScroll: true })
    }
    focusInput()
    const raf = requestAnimationFrame(() => {
      focusInput()
      requestAnimationFrame(focusInput)
    })
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
    }
  }, [state])

  useEffect(() => {
    setActiveNodeIdx(0)
  }, [query, activeCategoryIdx])

  const isSearching = query.trim().length > 0
  const activeCategory = categories[activeCategoryIdx] ?? categories[0] ?? null

  const menuW = isSearching ? 320 : 236
  const flyoutW = 296
  const menuMaxH = 400
  const rect = stageRef.current?.getBoundingClientRect()
  const stageW = rect?.width ?? 960
  const stageH = rect?.height ?? 640
  const maxX = Math.max(8, stageW - menuW - 12)
  const maxY = Math.max(8, stageH - menuMaxH - 12)
  const left = Math.max(8, Math.min(state.screenX, maxX))
  const top = Math.max(8, Math.min(state.screenY, maxY))
  const flipFlyoutLeft = left + menuW + flyoutW + 14 > stageW

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onClose()
      return
    }
    if (isSearching) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActiveNodeIdx((i) => (searchMatches.length ? (i + 1) % searchMatches.length : 0))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActiveNodeIdx((i) => (searchMatches.length ? (i - 1 + searchMatches.length) % searchMatches.length : 0))
      } else if (e.key === 'Enter' && searchMatches[activeNodeIdx]) {
        e.preventDefault()
        onPick(searchMatches[activeNodeIdx].kind)
      }
      return
    }

    if (flyoutOpen && activeCategory) {
      const flat = activeCategory.flat
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        setFlyoutOpen(false)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActiveNodeIdx((i) => (flat.length ? (i + 1) % flat.length : 0))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActiveNodeIdx((i) => (flat.length ? (i - 1 + flat.length) % flat.length : 0))
      } else if (e.key === 'Enter' && flat[activeNodeIdx]) {
        e.preventDefault()
        onPick(flat[activeNodeIdx].kind)
      }
      return
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveCategoryIdx((i) => (categories.length ? (i + 1) % categories.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveCategoryIdx((i) => (categories.length ? (i - 1 + categories.length) % categories.length : 0))
    } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
      if (activeCategory) {
        e.preventDefault()
        setFlyoutOpen(true)
        setActiveNodeIdx(0)
      }
    }
  }

  return (
    <div
      data-canvas-ui
      style={{ left, top }}
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault()
        e.stopPropagation()
      }}
      onWheel={(e) => e.stopPropagation()}
      onKeyDown={handleKeyDown}
      className="absolute z-50 flex items-start"
    >
      {/* Primary Menu Column */}
      <div
        style={{ width: menuW, maxHeight: menuMaxH }}
        className="shell-slate flex flex-col overflow-hidden border border-accent/55 shadow-2xl"
      >
        <div className="flex flex-col gap-1.5 border-b border-line/40 tone-well-80 p-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[9.5px] font-bold caps-8 text-accent">
              {state.addDynamicFrom
                ? 'Add Output & Connect'
                : state.connectFrom
                  ? 'Connect to Node'
                  : 'Add Node'}
            </span>
            <button type="button" onClick={onClose} className="text-faint hover:text-ink cursor-pointer">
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
              placeholder="Type to search nodes…"
              className="h-7 w-full border border-line/60 tone-panel-90 pl-7 pr-6 font-ui text-[11.5px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  inputRef.current?.focus()
                }}
                className="absolute right-1.5 text-faint hover:text-ink cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {onDisconnectExisting && (
            <button
              type="button"
              onClick={onDisconnectExisting}
              className="flex h-6 items-center justify-center gap-1.5 border border-alert/50 bg-alert/12 font-ui text-[10.5px] font-semibold text-alert hover:bg-alert/20 cursor-pointer"
            >
              <Unlink className="h-3 w-3" />
              Disconnect wire
            </button>
          )}
          {onAddEmptyPin && (
            <button
              type="button"
              onClick={onAddEmptyPin}
              className="flex h-6 items-center justify-center gap-1.5 border border-tint-cyan/50 bg-tint-cyan/12 font-ui text-[10.5px] font-semibold text-tint-cyan hover:bg-tint-cyan/20 cursor-pointer"
            >
              <Plus className="h-3 w-3" />
              Add empty output pin
            </button>
          )}
        </div>

        {/* Either Instant Ranked Search Results OR Compact Top-Level Categories */}
        {isSearching ? (
          <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-1.5">
            {searchMatches.map((tpl, idx) => (
              <button
                key={tpl.kind}
                type="button"
                onMouseEnter={() => setActiveNodeIdx(idx)}
                onClick={() => onPick(tpl.kind)}
                className={cn(
                  'flex items-start gap-2 border-l-2 px-2 py-1.5 text-left transition-colors cursor-pointer',
                  TONE_BORDER[tpl.tone ?? 'default'],
                  idx === activeNodeIdx ? 'bg-accent/18 text-ink' : 'hover:bg-ink/5 text-ink/90'
                )}
              >
                <span className="mt-0.5 shrink-0 text-accent">{tpl.icon ?? <Plus className="h-3.5 w-3.5" />}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate font-display text-[11.5px] font-bold text-ink">{tpl.label}</span>
                    <span className="shrink-0 font-ui text-[9px] text-faint">
                      {tpl.subgroup || tpl.group}
                    </span>
                  </span>
                  {tpl.description && <span className="line-clamp-1 text-[10px] text-dim">{tpl.description}</span>}
                </span>
              </button>
            ))}
            {searchMatches.length === 0 && (
              <div className="py-5 text-center text-[11px] text-faint">No matching nodes.</div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-0.5 p-1.5">
            {categories.map((cat, idx) => {
              const active = idx === activeCategoryIdx && flyoutOpen
              const highlighted = idx === activeCategoryIdx
              return (
                <button
                  key={cat.name}
                  type="button"
                  onMouseEnter={() => {
                    setActiveCategoryIdx(idx)
                    setFlyoutOpen(true)
                  }}
                  onClick={() => {
                    setActiveCategoryIdx(idx)
                    setFlyoutOpen(true)
                  }}
                  className={cn(
                    'flex items-center justify-between gap-2 px-2.5 py-2 text-left transition-colors cursor-pointer',
                    active
                      ? 'bg-accent/20 text-ink'
                      : highlighted
                        ? 'bg-ink/8 text-ink'
                        : 'text-ink/85 hover:bg-ink/5'
                  )}
                >
                  <span className="truncate font-display text-[12px] font-bold">{cat.name}</span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <span className="font-data text-[10px] text-faint">{cat.total}</span>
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

      {/* Cascading Subcategories & Nodes Flyout */}
      {!isSearching && flyoutOpen && activeCategory && (
        <div
          style={{
            width: flyoutW,
            maxHeight: menuMaxH,
            ...(flipFlyoutLeft ? { right: menuW + 4 } : { left: menuW + 4 })
          }}
          className="shell-slate absolute top-0 flex flex-col overflow-hidden border border-accent/55 shadow-2xl"
        >
          <div className="flex shrink-0 items-center justify-between border-b border-line/40 tone-well-80 px-2.5 py-1.5">
            <span className="font-label text-[9.5px] font-bold caps-10 text-accent">{activeCategory.name}</span>
            <span className="font-data text-[9.5px] text-faint">{activeCategory.total} nodes</span>
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-1.5">
            {activeCategory.subcategories.map((sub) => (
              <div key={sub.name} className="flex flex-col gap-0.5">
                <div className="px-1.5 pt-0.5 font-label text-[9px] font-bold caps-12 text-faint">
                  {sub.name}
                </div>
                {sub.items.map((tpl) => {
                  const flatIdx = activeCategory.flat.indexOf(tpl)
                  const isFocused = flatIdx === activeNodeIdx
                  return (
                    <button
                      key={tpl.kind}
                      type="button"
                      onMouseEnter={() => setActiveNodeIdx(flatIdx)}
                      onClick={() => onPick(tpl.kind)}
                      className={cn(
                        'flex items-start gap-2 border-l-2 px-2 py-1.5 text-left transition-colors cursor-pointer',
                        TONE_BORDER[tpl.tone ?? 'default'],
                        isFocused ? 'bg-accent/18 text-ink' : 'hover:bg-ink/5 text-ink/90'
                      )}
                    >
                      <span className="mt-0.5 shrink-0 text-accent">{tpl.icon ?? <Plus className="h-3.5 w-3.5" />}</span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-display text-[11.5px] font-bold text-ink">{tpl.label}</span>
                        {tpl.description && (
                          <span className="line-clamp-1 text-[10px] text-dim">{tpl.description}</span>
                        )}
                      </span>
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
