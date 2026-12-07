import { useMemo, useState } from 'react'
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react'
import type { Storyboard, StoryboardKind } from '@shared/game/storyboards'
import { cn } from '../../../lib/cn'
import { Popover } from '../../ui'
import { BOARD_KIND_BY_ID, BOARD_KIND_LIST, PRESENTATION_LABEL, resolveBoardKind } from './boardKindMeta'

/**
 * Rich visual card-based Storyboard Switcher Popover (replaces bare text dropdowns).
 * Displays Board Kind icon & badge, node count, presentation mode, description,
 * kind filter chips, search, and an inline "+ New Storyboard" trigger.
 */
export function StoryboardSwitcher({
  activeBoard,
  boards,
  worldId,
  onSelect,
  onCreateNew
}: {
  activeBoard: Storyboard
  boards: readonly Storyboard[]
  worldId: string
  onSelect: (boardId: string) => void
  onCreateNew: () => void
}) {
  const [query, setQuery] = useState('')
  const [kindFilter, setKindFilter] = useState<StoryboardKind | 'all'>('all')

  const activeKind = resolveBoardKind(activeBoard)
  const activeMeta = BOARD_KIND_BY_ID[activeKind]

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return boards
      .filter((b) => {
        if (kindFilter !== 'all' && resolveBoardKind(b) !== kindFilter) return false
        if (!q) return true
        return (
          b.title.toLowerCase().includes(q) ||
          b.id.toLowerCase().includes(q) ||
          (b.description ?? '').toLowerCase().includes(q) ||
          (b.tags ?? []).some((tg) => tg.toLowerCase().includes(q))
        )
      })
      .sort((a, b) => {
        // Current world's boards first, then recently edited
        const aLocal = a.worldId === worldId ? 0 : 1
        const bLocal = b.worldId === worldId ? 0 : 1
        if (aLocal !== bLocal) return aLocal - bLocal
        return (b.updatedAt ?? 0) - (a.updatedAt ?? 0)
      })
  }, [boards, kindFilter, query, worldId])

  return (
    <Popover
      side="bottom"
      align="start"
      className="w-[420px] max-w-[92vw] p-0"
      trigger={
        <button
          type="button"
          title="Switch storyboard"
          className="flex h-8 min-w-[240px] max-w-[340px] items-center gap-2 border border-line/60 tone-well-80 px-2.5 text-left transition-colors hover:border-accent cursor-pointer"
        >
          <span className={cn('shrink-0', activeMeta.toneClass)}>{activeMeta.icon}</span>
          <span className="min-w-0 flex-1 truncate font-display text-[12.5px] font-bold text-ink">
            {activeBoard.title || activeBoard.id}
          </span>
          <span
            className={cn(
              'shrink-0 border px-1.5 py-0.5 font-label text-[8.5px] font-bold caps-8',
              activeMeta.borderClass,
              activeMeta.bgClass,
              activeMeta.toneClass
            )}
          >
            {activeMeta.badge}
          </span>
          <span className="shrink-0 font-data text-[10px] text-dim">{activeBoard.nodes.length}n</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-dim" />
        </button>
      }
    >
      {(close) => (
        <div className="flex max-h-[65vh] flex-col overflow-hidden font-ui">
          {/* Search + New Header */}
          <div className="flex items-center gap-1.5 border-b border-line/45 tone-well-70 p-2">
            <div className="relative flex flex-1 items-center">
              <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-faint" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search storyboards by name, purpose, or #tag…"
                className="h-7 w-full border border-line/55 tone-panel-85 pl-7 pr-6 text-[11.5px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-1.5 text-dim hover:text-ink cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                close()
                onCreateNew()
              }}
              className="inline-flex h-7 shrink-0 items-center gap-1 border border-accent bg-accent/15 px-2.5 text-[11px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
            >
              <Plus className="h-3 w-3" />
              <span>New</span>
            </button>
          </div>

          {/* Kind Filter Chips */}
          <div className="flex flex-wrap items-center gap-1 border-b border-line/35 tone-well-50 px-2 py-1.5">
            <button
              type="button"
              onClick={() => setKindFilter('all')}
              className={cn(
                'h-6 border px-2 text-[10px] font-semibold cursor-pointer',
                kindFilter === 'all'
                  ? 'border-accent bg-accent/18 text-ink'
                  : 'border-line/40 tone-panel-80 text-dim hover:text-ink'
              )}
            >
              All ({boards.length})
            </button>
            {BOARD_KIND_LIST.map((item) => {
              const count = boards.filter((b) => resolveBoardKind(b) === item.kind).length
              const active = kindFilter === item.kind
              return (
                <button
                  key={item.kind}
                  type="button"
                  onClick={() => setKindFilter(item.kind)}
                  className={cn(
                    'inline-flex h-6 items-center gap-1 border px-2 text-[10px] font-semibold cursor-pointer',
                    active
                      ? `${item.borderClass} ${item.bgClass} text-ink`
                      : 'border-line/40 tone-panel-80 text-dim hover:text-ink'
                  )}
                >
                  <span className={item.toneClass}>{item.shortLabel}</span>
                  <span className="font-data text-[9.5px] text-faint">{count}</span>
                </button>
              )
            })}
          </div>

          {/* Rich Storyboard Cards */}
          <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-2">
            {filtered.length === 0 ? (
              <div className="py-6 text-center text-[11.5px] text-dim">No matching storyboards.</div>
            ) : (
              filtered.map((board) => {
                const bKind = resolveBoardKind(board)
                const meta = BOARD_KIND_BY_ID[bKind]
                const selected = board.id === activeBoard.id
                const isGlobal = !board.worldId
                return (
                  <button
                    key={board.id}
                    type="button"
                    onClick={() => {
                      onSelect(board.id)
                      close()
                    }}
                    className={cn(
                      'flex flex-col gap-1 border p-2 text-left transition-colors cursor-pointer',
                      selected
                        ? `${meta.borderClass} ${meta.bgClass}`
                        : 'border-line/40 tone-well-60 hover:border-accent/60 hover:tone-panel-85'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className={cn('shrink-0', meta.toneClass)}>{meta.icon}</span>
                        <span className="truncate font-display text-[12.5px] font-bold text-ink">
                          {board.title || board.id}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          className={cn(
                            'border px-1.5 py-0.5 font-label text-[8.5px] font-bold caps-8',
                            meta.borderClass,
                            meta.bgClass,
                            meta.toneClass
                          )}
                        >
                          {meta.badge}
                        </span>
                        <span className="font-data text-[10px] text-dim">
                          {board.nodes.length} nodes · {PRESENTATION_LABEL[board.presentation ?? 'stage']}
                        </span>
                        {selected && <Check className="h-3.5 w-3.5 text-accent" />}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="line-clamp-1 text-[11px] text-dim">
                        {board.description || meta.summary}
                      </span>
                      <span className="shrink-0 font-label text-[8.5px] caps-8 text-faint">
                        {isGlobal
                          ? board.targetWorldMode === 'specific' && board.targetWorldId
                            ? `→ ${board.targetWorldId}`
                            : 'Global'
                          : 'This World'}
                      </span>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </Popover>
  )
}
