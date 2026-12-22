import { cn } from '../../lib/cn'

/** `#tag` chips; clicking one calls `onPick` (filter by it) without opening the card under it. */
export function TagChips({ tags, onPick, limit = 5, className }: { tags: readonly string[]; onPick?: (tag: string) => void; limit?: number; className?: string }) {
  if (!tags.length) return null
  const shown = tags.slice(0, limit)
  return (
    <div className={cn('flex flex-wrap gap-1', className)}>
      {shown.map((t) => (
        <button
          key={t}
          type="button"
          title={`Show only #${t}`}
          onClick={(e) => {
            e.stopPropagation()
            onPick?.(t)
          }}
          className="border border-line/40 tone-well-60 px-1.5 py-0.5 font-data text-[9px] text-faint transition-colors hover:border-accent/60 hover:text-accent cursor-pointer"
        >
          #{t}
        </button>
      ))}
      {tags.length > shown.length && <span className="px-1 font-data text-[9px] text-faint">+{tags.length - shown.length}</span>}
    </div>
  )
}
