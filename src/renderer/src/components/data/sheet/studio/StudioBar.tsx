import type { ReactNode } from 'react'
import { Sparkles, UserPlus } from 'lucide-react'
import { Button } from '../../../ui'

export function StudioBar({ lead, picker, onNew, children }: { lead?: ReactNode; picker?: ReactNode; onNew?: () => void; children?: ReactNode }) {
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line/55 tone-panel-90 px-3 py-1.5">
      {lead}
      <Sparkles className="h-4 w-4 shrink-0 text-accent" />
      <span className="font-display text-[13px] font-bold text-ink">Character Studio</span>
      {picker}
      {onNew && (
        <Button size="sm" variant="secondary" icon={<UserPlus />} title="Create a new character and open it here" onClick={onNew}>
          New
        </Button>
      )}
      <span className="flex-1" />
      {children}
    </header>
  )
}
