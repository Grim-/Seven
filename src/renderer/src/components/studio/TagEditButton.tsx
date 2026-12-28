import { useRef, useState } from 'react'
import { Tag } from 'lucide-react'
import { cleanTagList } from '@shared/tags'
import { cn } from '../../lib/cn'
import { FloatLayer, TagInput } from '../ui'

/** A tag button that opens a tag editor beside it. `open` / `onOpenChange` make it controlled (a menu's "Edit tags"). */
export function TagEditButton({
  tags,
  onChange,
  suggestions,
  open,
  onOpenChange,
  className
}: {
  tags: readonly string[]
  onChange: (next: string[]) => void
  suggestions: string[]
  open?: boolean
  onOpenChange?: (open: boolean) => void
  className?: string
}) {
  const anchor = useRef<HTMLButtonElement>(null)
  const [ownOpen, setOwnOpen] = useState(false)
  const shown = open ?? ownOpen
  const setShown = (next: boolean) => (onOpenChange ? onOpenChange(next) : setOwnOpen(next))
  return (
    <>
      <button
        ref={anchor}
        type="button"
        title={tags.length ? `Tags: ${tags.join(', ')} (click to edit)` : 'Add tags'}
        onClick={(e) => {
          e.stopPropagation()
          setShown(!shown)
        }}
        className={cn(
          'flex h-6 w-6 items-center justify-center border border-line/45 tone-well-70 transition-colors hover:border-accent/60 hover:text-accent cursor-pointer',
          tags.length ? 'text-accent' : 'text-dim',
          shown && 'border-accent/60 text-accent',
          className
        )}
      >
        <Tag className="h-3 w-3" />
      </button>
      {shown && (
        <FloatLayer anchor={anchor} onClose={() => setShown(false)} className="w-72 p-2.5">
          <div onClick={(e) => e.stopPropagation()}>
            <TagInput value={[...tags]} onChange={(next) => onChange(cleanTagList(next))} suggestions={suggestions} />
          </div>
        </FloatLayer>
      )}
    </>
  )
}
