import type { ReactNode } from 'react'
import { ArrowLeft, ArrowUpDown, ChevronDown, Copy, CopyPlus, Download, Plus, Trash2, Upload } from 'lucide-react'
import { cn } from '../../lib/cn'
import { GraphSaveBar, type GraphSaveBarProps } from '../nodeGraph/GraphSaveBar'
import { Button, openMenu, type MenuItem } from '../ui'
import { StudioItemHeader } from './StudioItemHeader'

export interface StudioPortabilityActions {
  onImport?: () => void
  importLabel?: string
  onExport?: () => void
  exportLabel?: string
  onCopyRecipe?: () => void
  copyRecipeLabel?: string
}

/**
 * Unified top header shared across all node & item studios (Map Generator / Mutator, VFX Studio,
 * Logic Board Studio, Storyboard Studio):
 * 1. Identity zone (Back, optional switcher/badge, inline name + compact tag/description popovers, status)
 * 2. Shared studio actions grouped together (New, Save / Save As dropdown, Import / Export dropdown, Delete)
 * 3. Editor-specific controls in their own clearly separated right-hand section.
 */
export function StudioHeader({
  className,
  onBack,
  backLabel = 'Back',
  backTitle,
  lead,
  name,
  onRename,
  tags,
  onTags,
  tagSuggestions,
  description,
  onDescription,
  status,
  onNew,
  newLabel = 'New',
  newTitle,
  save,
  onSaveCopy,
  portability,
  onDelete,
  deleteTitle = 'Delete',
  editorControls
}: {
  className?: string
  onBack?: () => void
  backLabel?: string
  backTitle?: string
  /** Optional leading switcher or kind badge (e.g. BoardSwitcher, MapGraphKindBadge, BoardBadge). */
  lead?: ReactNode
  name: string
  onRename: (name: string) => void
  tags: readonly string[]
  onTags: (tags: string[]) => void
  tagSuggestions: string[]
  description?: string
  onDescription?: (description: string) => void
  /** Compact status badge beside the identity (e.g. Saved / Built-in, space · category). */
  status?: ReactNode
  /** Shared Add / New action. */
  onNew?: () => void
  newLabel?: string
  newTitle?: string
  /** Recipe-based Save dropdown (Overwrite / Save as New). */
  save?: GraphSaveBarProps
  /** For autosaved studios (Logic Boards, Storyboards): quick Save as Copy inside the Save dropdown. */
  onSaveCopy?: () => void
  /** Unified Import / Export / Copy recipe dropdown. */
  portability?: StudioPortabilityActions
  /** Shared Delete action. */
  onDelete?: () => void
  deleteTitle?: string
  /** Controls specific to this particular editor, rendered in their own dedicated section. */
  editorControls?: ReactNode
}) {
  const portabilityItems: MenuItem[] = []
  if (portability?.onImport) {
    portabilityItems.push({
      label: portability.importLabel ?? 'Import…',
      icon: <Upload className="h-3.5 w-3.5" />,
      onSelect: portability.onImport
    })
  }
  if (portability?.onExport) {
    portabilityItems.push({
      label: portability.exportLabel ?? 'Export…',
      icon: <Download className="h-3.5 w-3.5" />,
      onSelect: portability.onExport
    })
  }
  if (portability?.onCopyRecipe) {
    if (portabilityItems.length) portabilityItems.push({ separator: true, label: '' })
    portabilityItems.push({
      label: portability.copyRecipeLabel ?? 'Copy recipe text',
      icon: <Copy className="h-3.5 w-3.5" />,
      onSelect: portability.onCopyRecipe
    })
  }

  const hasSharedActions = Boolean(onNew || save || onSaveCopy || portabilityItems.length || onDelete)

  return (
    <header className={cn('flex shrink-0 flex-wrap items-center justify-between gap-2 border-b tone-panel-90 px-3 py-1.5 font-ui select-none', className)}>
      {/* Zone 1: Identity + Shared Studio Actions (New, Save, Import/Export, Delete) */}
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {onBack && (
          <Button size="sm" variant="ghost" icon={<ArrowLeft className="h-3.5 w-3.5" />} onClick={onBack} title={backTitle ?? backLabel}>
            {backLabel}
          </Button>
        )}
        {lead}
        <StudioItemHeader
          name={name}
          onRename={onRename}
          tags={tags}
          onTags={onTags}
          tagSuggestions={tagSuggestions}
          description={description}
          onDescription={onDescription}
        />
        {status}

        {hasSharedActions && (
          <>
            <span className="h-4 w-px bg-line/50" aria-hidden />
            <div className="flex flex-wrap items-center gap-1">
              {onNew && (
                <Button size="sm" variant="ghost" icon={<Plus className="h-3.5 w-3.5" />} onClick={onNew} title={newTitle ?? newLabel}>
                  {newLabel}
                </Button>
              )}

              {save ? (
                <GraphSaveBar {...save} />
              ) : onSaveCopy ? (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<CopyPlus className="h-3.5 w-3.5" />}
                  title={`Save a copy of "${name}" (changes save automatically)`}
                  onClick={onSaveCopy}
                >
                  Save As
                </Button>
              ) : null}

              {portabilityItems.length > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<ArrowUpDown className="h-3.5 w-3.5" />}
                  title="Import or export"
                  onClick={(e) => openMenu(e, 'Import / Export', portabilityItems)}
                  onContextMenu={(e) => openMenu(e, 'Import / Export', portabilityItems)}
                >
                  <span>Import / Export</span>
                  <ChevronDown className="h-3 w-3 opacity-70" />
                </Button>
              )}

              {onDelete && (
                <Button size="sm" variant="ghost" icon={<Trash2 className="h-3.5 w-3.5 text-alert" />} onClick={onDelete} title={deleteTitle}>
                  Delete
                </Button>
              )}
            </div>
          </>
        )}
      </div>

      {/* Zone 2: Editor-Specific Controls (own dedicated section) */}
      {editorControls && (
        <div className="flex flex-wrap items-center gap-1.5 border-l border-line/40 pl-2">
          {editorControls}
        </div>
      )}
    </header>
  )
}
