import { useState, type MouseEvent } from 'react'
import { Check, MoreHorizontal } from 'lucide-react'
import { cn } from '../../lib/cn'
import { InlineEdit, openMenu, usableItems, type MenuItem } from '../ui'
import { PropertyList } from './PropertyList'
import { StudioPreview } from './StudioPreview'
import { TagEditButton } from './TagEditButton'
import { TagChips } from './TagChips'
import type { StudioItem } from './studioTypes'

const ICON_BUTTON =
  'flex h-6 w-6 items-center justify-center border border-line/45 tone-well-70 text-dim transition-colors hover:border-accent/60 hover:text-accent cursor-pointer'

/** A saved studio item: thumbnail, click-to-rename name, facts, tags (edited in place), quick buttons and the full menu. */
export function StudioItemCard({
  item,
  nameOf,
  menu,
  quick = [],
  tagSuggestions,
  editingTags,
  onEditTags,
  onOpen,
  onRename,
  onSetTags,
  onTag,
  selected,
  selecting,
  onPick,
  onToggle,
  onMenu
}: {
  item: StudioItem
  /** Names what its properties start as (`usePropertyNames`). */
  nameOf?: (id: string) => string | undefined
  menu: MenuItem[]
  selected: boolean
  /** Something on the page is selected: the check shows on every card. */
  selecting: boolean
  /** A click; returns true when it was taken as selection (modifier held, or selecting). */
  onPick: (e: MouseEvent) => boolean
  onToggle: () => void
  /** Right-click; defaults to this card's menu. */
  onMenu?: (e: MouseEvent) => void
  quick?: MenuItem[]
  tagSuggestions: string[]
  editingTags: boolean
  onEditTags: (open: boolean) => void
  onOpen: () => void
  onRename: (name: string) => void
  onSetTags: (tags: string[]) => void
  onTag: (tag: string) => void
}) {
  const [hovered, setHovered] = useState(false)
  return (
    <div
      role="button"
      tabIndex={0}
      data-grid-cell
      aria-selected={selected}
      onClick={(e) => {
        if (!onPick(e)) onOpen()
      }}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return
        if (e.key === 'Enter') {
          e.preventDefault()
          onOpen()
        } else if (e.key === ' ') {
          e.preventDefault()
          onToggle()
        }
      }}
      onContextMenu={(e) => (onMenu ? onMenu(e) : openMenu(e, item.name, menu))}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn(
        'group flex flex-col overflow-hidden border border-l-2 tone-panel-80 text-left transition-colors hover:border-accent/70 hover:tone-panel-90 focus-visible:border-accent cursor-pointer',
        selected ? 'border-accent border-l-accent ring-1 ring-accent/60' : 'border-line/55 border-l-accent/70'
      )}
    >
      <StudioPreview
        thumb={item.thumb}
        icon={item.icon}
        live={hovered}
        corner={
          <button
            type="button"
            title={selected ? 'Deselect (Space)' : 'Select (Space, Ctrl+click, Shift+click)'}
            aria-pressed={selected}
            onClick={(e) => {
              e.stopPropagation()
              onToggle()
            }}
            className={cn(
              'flex h-6 w-6 items-center justify-center border transition-opacity cursor-pointer',
              selected ? 'border-accent bg-accent text-bg opacity-100' : 'border-line/70 tone-well-90 text-dim hover:border-accent hover:text-accent',
              !selected && !selecting && 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 touch:opacity-100'
            )}
          >
            <Check className="h-3.5 w-3.5" />
          </button>
        }
      />
      <div className="flex flex-1 flex-col gap-1.5 px-3 py-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1" onClick={(e) => e.stopPropagation()}>
            <InlineEdit
              value={item.name}
              onSave={(next) => next.trim() && next.trim() !== item.name && onRename(next.trim())}
              required
              title="Click to rename"
              className="truncate font-display text-[13px] font-bold text-ink"
            />
          </div>
          <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 touch:opacity-100">
            {usableItems(quick).map((q) => (
              <button
                key={q.label}
                type="button"
                title={q.label}
                onClick={(e) => {
                  e.stopPropagation()
                  q.onSelect?.()
                }}
                className={ICON_BUTTON}
              >
                {q.icon}
              </button>
            ))}
            <TagEditButton tags={item.tags} onChange={onSetTags} suggestions={tagSuggestions} open={editingTags} onOpenChange={onEditTags} />
            <button
              type="button"
              title="More"
              onClick={(e) => {
                e.stopPropagation()
                openMenu(e, item.name, menu)
              }}
              className={ICON_BUTTON}
            >
              <MoreHorizontal className="h-3 w-3" />
            </button>
          </div>
        </div>
        {item.facts && <div className="flex flex-wrap items-center gap-1.5 font-data text-[9.5px] text-faint">{item.facts}</div>}
        {item.description && <p className="line-clamp-2 text-[11px] leading-snug text-dim">{item.description}</p>}
        <PropertyList properties={item.properties} nameOf={nameOf} />
        <TagChips tags={item.tags} onPick={onTag} className="mt-auto" />
      </div>
    </div>
  )
}
