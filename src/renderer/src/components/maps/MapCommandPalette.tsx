import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Search, X } from 'lucide-react'
import { cn } from '../../lib/cn'

export interface MapPaletteAction {
  id: string
  label: string
  group: string
  subtitle?: string
  shortcut?: string
  icon?: ReactNode
  run: () => void
}

/**
 * Instant `Ctrl+K` fuzzy Command Palette for the Map Editor.
 * Surfaces Voronoi seeding, quick tool switches, jumping to any Region/Place/Object/Spawner/NPC,
 * and jumping straight into Storyboards or Play View without fighting sidebars.
 */
export function MapCommandPalette({
  open,
  actions,
  onClose
}: {
  open: boolean
  actions: readonly MapPaletteAction[]
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [activeIdx, setActiveIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActiveIdx(0)
    const t = setTimeout(() => inputRef.current?.focus(), 10)
    return () => clearTimeout(t)
  }, [open])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return actions.slice(0, 40)
    return actions
      .filter(
        (a) =>
          a.label.toLowerCase().includes(q) ||
          a.group.toLowerCase().includes(q) ||
          (a.subtitle?.toLowerCase().includes(q) ?? false)
      )
      .slice(0, 40)
  }, [actions, query])

  useEffect(() => {
    setActiveIdx(0)
  }, [query])

  if (!open) return null

  const runAction = (action: MapPaletteAction | undefined) => {
    if (!action) return
    onClose()
    action.run()
  }

  return (
    <div
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      className="fixed inset-0 z-50 flex items-start justify-center bg-bg/55 pt-[12vh] backdrop-blur-[2px] p-4"
    >
      <div className="shell-slate flex w-full max-w-[540px] flex-col overflow-hidden border-t-2 border-t-accent shadow-2xl">
        {/* Search Input */}
        <div className="flex items-center gap-2.5 border-b border-line/40 px-3.5 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-accent" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                onClose()
              } else if (e.key === 'ArrowDown') {
                e.preventDefault()
                setActiveIdx((i) => (filtered.length ? (i + 1) % filtered.length : 0))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setActiveIdx((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                runAction(filtered[activeIdx])
              }
            }}
            placeholder="Jump to place or region, seed Voronoi, drop object, switch tool…"
            className="flex-1 bg-transparent font-ui text-[13px] text-ink placeholder:text-faint focus:outline-none"
          />
          <button type="button" onClick={onClose} className="text-dim hover:text-ink cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[52vh] overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <div className="py-6 text-center text-[12px] text-dim">No matching map actions.</div>
          ) : (
            filtered.map((action, idx) => (
              <button
                key={action.id}
                type="button"
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => runAction(action)}
                className={cn(
                  'flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors cursor-pointer',
                  idx === activeIdx ? 'bg-accent/15 text-ink' : 'text-dim hover:bg-accent/10 hover:text-ink'
                )}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="shrink-0 text-accent">{action.icon}</span>
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate font-display text-[12.5px] font-bold text-ink">{action.label}</span>
                    {action.subtitle && <span className="truncate text-[10.5px] text-dim">{action.subtitle}</span>}
                  </div>
                </div>
                <span className="shrink-0 font-data text-[10px] text-faint">
                  {action.shortcut || action.group}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
