import type { MouseEvent, ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { InlineEdit } from '../ui'

/** Renaming one of a set of chips in place: the one being renamed, and what is done with its new name. */
export interface ChipRename {
  open: boolean
  onOpen: (open: boolean) => void
  onName: (name: string) => void
}

/** One of a world's maps as a small tab: click to show it, right-click for its menu, double-click to rename it in place. */
export function MapChip({ name, current, title, icon, rename, onClick, onMenu }: { name: string; current: boolean; title: string; icon?: ReactNode; rename?: ChipRename; onClick: () => void; onMenu: (e: MouseEvent) => void }) {
  const look = cn(
    'flex h-6 items-center gap-1.5 border px-2 font-label text-[10px] font-bold caps-5 transition-colors',
    current ? 'border-secondary-ink/70 bg-secondary/15 text-secondary-ink' : 'border-line/50 tone-well-50 text-dim hover:border-accent hover:text-ink'
  )
  if (rename?.open) {
    return (
      <span className={look}>
        {icon}
        <InlineEdit required startOpen value={name} onSave={rename.onName} onDone={() => rename.onOpen(false)} />
      </span>
    )
  }
  return (
    <button type="button" onClick={onClick} onDoubleClick={rename && (() => rename.onOpen(true))} onContextMenu={onMenu} title={title} className={cn(look, 'cursor-pointer')}>
      {icon}
      <span className="max-w-32 truncate">{name}</span>
    </button>
  )
}
