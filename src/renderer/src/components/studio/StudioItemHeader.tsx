import { useRef, useState } from 'react'
import { CopyPlus, FileText } from 'lucide-react'
import { cn } from '../../lib/cn'
import { FloatLayer, InlineEdit } from '../ui'
import { StoryMarkdownInput } from '../worlds/inspector/StoryLinkInput'
import { TagEditButton } from './TagEditButton'

/**
 * The open item's name (click to rename, plain text), tags and description, the same in every studio editor.
 * Each editor passes its own save path, so renames are undoable where the editor has history.
 */
export function StudioItemHeader({
  name,
  onRename,
  tags,
  onTags,
  tagSuggestions,
  description,
  onDescription,
  onSaveCopy,
  className
}: {
  name: string
  onRename: (name: string) => void
  tags: readonly string[]
  onTags: (tags: string[]) => void
  tagSuggestions: string[]
  description?: string
  onDescription?: (description: string) => void
  /** Saves a copy of the item beside it (its edits save into it as they are made). */
  onSaveCopy?: () => void
  className?: string
}) {
  const descAnchor = useRef<HTMLButtonElement>(null)
  const [descOpen, setDescOpen] = useState(false)
  return (
    <div className={cn('flex min-w-0 flex-wrap items-center gap-2', className)}>
      <InlineEdit
        value={name}
        onSave={(next) => {
          if (next.trim() && next.trim() !== name) onRename(next.trim())
        }}
        required
        title="Click to rename"
        className="max-w-64 truncate font-display text-[13px] font-bold text-ink"
      />
      <TagEditButton tags={tags} onChange={onTags} suggestions={tagSuggestions} />
      {onDescription && (
        <>
          <button
            ref={descAnchor}
            type="button"
            title={description ? `Description: ${description}` : 'Add a description'}
            onClick={() => setDescOpen((o) => !o)}
            className={cn(
              'flex h-6 w-6 items-center justify-center border border-line/45 tone-well-70 transition-colors hover:border-accent/60 hover:text-accent cursor-pointer',
              description ? 'text-accent' : 'text-dim',
              descOpen && 'border-accent/60'
            )}
          >
            <FileText className="h-3 w-3" />
          </button>
          {descOpen && (
            <FloatLayer anchor={descAnchor} onClose={() => setDescOpen(false)} className="w-96 p-2.5 phone:w-full">
              <StoryMarkdownInput value={description ?? ''} onValue={onDescription} placeholder="What is it for…" className="min-h-20 text-[11.5px] leading-snug" />
            </FloatLayer>
          )}
        </>
      )}
      {onSaveCopy && (
        <button
          type="button"
          title={`Save a copy of "${name}" (changes here save into it as you go)`}
          onClick={onSaveCopy}
          className="flex h-6 w-6 cursor-pointer items-center justify-center border border-line/45 tone-well-70 text-dim transition-colors hover:border-accent/60 hover:text-accent"
        >
          <CopyPlus className="h-3 w-3" />
        </button>
      )}
    </div>
  )
}
