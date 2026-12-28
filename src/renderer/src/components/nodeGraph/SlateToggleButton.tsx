import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

/** A node editor toolbar button that opens or closes one of its slates; `warn` marks it while the slate has something wrong to show. */
export function SlateToggleButton({ icon, label, on, warn = false, title, onClick }: { icon: ReactNode; label: ReactNode; on: boolean; warn?: boolean; title?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={cn(
        'inline-flex h-7 cursor-pointer items-center gap-1 border px-2 font-label text-[10px] font-semibold [&>svg]:h-3 [&>svg]:w-3',
        on ? 'border-accent bg-accent/20 text-accent' : warn ? 'border-alert/60 tone-well-70 text-alert' : 'border-line/55 tone-well-70 text-dim hover:text-ink'
      )}
    >
      {icon}
      <span>{label}</span>
    </button>
  )
}
