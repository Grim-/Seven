import type { MouseEvent, ReactNode } from 'react'
import { cn } from '../../../lib/cn'
import type { OutlineGroup } from './useSpaceOutline'

/** One row for every thing of a look on a map layer (all its campfires): click picks them all, right-click acts on them. */
export function ThingGroupRow({ group, thumb, picked, onPick, onMenu }: { group: OutlineGroup; thumb: ReactNode; picked: boolean; onPick: (group: OutlineGroup) => void; onMenu: (e: MouseEvent, group: OutlineGroup) => void }) {
  return (
    <button
      type="button"
      onClick={() => onPick(group)}
      onContextMenu={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onMenu(e, group)
      }}
      title={`${group.name} · ${group.ids.length}`}
      className={cn(
        'flex h-8 shrink-0 cursor-pointer items-center gap-2 border-l-2 pl-6 pr-2 text-left transition-colors',
        picked ? 'border-l-accent bg-accent/12 text-ink' : 'border-l-transparent text-dim hover:bg-ink/[0.04] hover:text-ink'
      )}
    >
      <span className="grid h-6 w-6 shrink-0 place-items-center">{thumb}</span>
      <span className="min-w-0 flex-1 truncate font-ui text-[12px]">{group.name}</span>
      <span className="shrink-0 font-data text-[10.5px] text-faint">×{group.ids.length}</span>
    </button>
  )
}
