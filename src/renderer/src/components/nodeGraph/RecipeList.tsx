import { Trash2 } from 'lucide-react'
import { cn } from '../../lib/cn'

export interface RecipeListItem {
  id: string
  name: string
  /** A short tag beside the name (its category). */
  tag?: string
  description?: string
  /** Shows a delete button (a saved recipe; built-in ones have none). */
  removable?: boolean
}

/** A graph editor's recipes: each a card with its name, tag and description; click to use it. */
export function RecipeList({
  items,
  activeId,
  onPick,
  onDelete
}: {
  items: readonly RecipeListItem[]
  activeId?: string | null
  onPick: (id: string) => void
  onDelete?: (id: string) => void
}) {
  return (
    <div className="grid grid-cols-1 gap-1.5">
      {items.map((rec) => (
        <div
          key={rec.id}
          className={cn(
            'flex items-start justify-between gap-2 border p-2 transition-colors',
            rec.id === activeId ? 'border-accent bg-accent/12' : 'border-line/45 tone-well-60 hover:border-accent/60'
          )}
        >
          <button type="button" onClick={() => onPick(rec.id)} className="min-w-0 flex-1 text-left cursor-pointer">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-ui text-[11px] font-semibold text-ink">{rec.name}</span>
              {rec.tag && (
                <span className="shrink-0 rounded-sm border border-line/50 px-1 py-0.2 font-mono text-[8.5px] uppercase text-dim">{rec.tag}</span>
              )}
            </div>
            {rec.description && <p className="mt-0.5 line-clamp-2 text-[10px] text-dim">{rec.description}</p>}
          </button>
          {rec.removable && onDelete && (
            <button type="button" onClick={() => onDelete(rec.id)} title="Delete saved recipe" className="shrink-0 p-1 text-faint hover:text-alert cursor-pointer">
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
