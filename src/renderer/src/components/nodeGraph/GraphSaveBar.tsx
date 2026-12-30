import { useEffect, useRef, useState } from 'react'
import { ChevronDown, CopyPlus, Save } from 'lucide-react'
import { cn } from '../../lib/cn'
import { Button, FLOAT_PANEL, FloatLayer, Input, openMenu } from '../ui'

export interface GraphSaveBarProps {
  /** Active recipe/item name (shown in the Overwrite action and used to derive the default copy name). */
  current: string
  /** Optional initial name when saving as a new recipe. */
  suggestedNewName?: string
  /** True when the active graph exists as a saved vault item that can be overwritten in place. */
  canUpdate: boolean
  /** True when the active graph is a read-only built-in recipe. */
  isBuiltin?: boolean
  /** Style the Save trigger as primary when there is no Apply button beside it. */
  primaryWhenUpdatable?: boolean
  /** Custom label for the dropdown trigger (defaults to "Save" when updatable, "Save As" otherwise). */
  label?: string
  /** Singular noun describing what is being saved (defaults to "recipe", e.g. "map", "world"). */
  noun?: string
  busy?: boolean
  onUpdate?: () => void
  onSaveCopy: (name: string) => void
}

/**
 * Single top-bar "Save" / "Save As" dropdown button for node studios: clearly offers both
 * Overwrite current recipe and Save as New recipe (with inline name entry) in one place.
 */
export function GraphSaveBar({
  current,
  suggestedNewName,
  canUpdate,
  isBuiltin = false,
  primaryWhenUpdatable = false,
  label,
  noun = 'recipe',
  busy = false,
  onUpdate,
  onSaveCopy
}: GraphSaveBarProps) {
  const [open, setOpen] = useState(false)
  const [namingNew, setNamingNew] = useState(false)
  const [name, setName] = useState('')
  const triggerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const titleNoun = noun.charAt(0).toUpperCase() + noun.slice(1)
  const defaultNew = (suggestedNewName?.trim() || (canUpdate || isBuiltin ? `${current} (Copy)` : current)).trim() || `New ${titleNoun}`
  const triggerLabel = label ?? (canUpdate && onUpdate ? 'Save' : 'Save As')

  const openMenuPopover = (startNaming = false) => {
    setName(defaultNew)
    setNamingNew(startNaming)
    setOpen(true)
  }

  useEffect(() => {
    if (!open || !namingNew) return
    const id = window.requestAnimationFrame(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    })
    return () => window.cancelAnimationFrame(id)
  }, [open, namingNew])

  const submitNew = () => {
    const finalName = name.trim() || defaultNew
    onSaveCopy(finalName)
    setOpen(false)
    setNamingNew(false)
  }

  const overwriteTitle = canUpdate && onUpdate
    ? `Save changes to "${current}"`
    : isBuiltin
      ? `"${current}" is a built-in ${noun} — save as new instead`
      : 'Not saved yet — save as new first'

  return (
    <div
      ref={triggerRef}
      className="relative flex items-center"
      onContextMenu={(e) =>
        openMenu(e, current, [
          ...(onUpdate
            ? [
                {
                  label: canUpdate ? `Save "${current}"` : `Save ${titleNoun}`,
                  icon: <Save className="h-3.5 w-3.5" />,
                  disabled: !canUpdate || busy,
                  hint: overwriteTitle,
                  onSelect: onUpdate
                }
              ]
            : []),
          {
            label: 'Save as New…',
            icon: <CopyPlus className="h-3.5 w-3.5" />,
            disabled: busy,
            hint: `Save as a brand-new ${noun} in your vault`,
            onSelect: () => openMenuPopover(true)
          }
        ])
      }
    >
      <Button
        size="sm"
        variant={primaryWhenUpdatable ? 'primary' : 'secondary'}
        icon={<Save className="h-3.5 w-3.5" />}
        disabled={busy}
        title={canUpdate && onUpdate ? `Save "${current}" or save a copy` : `Save as a new ${noun}`}
        onClick={() => (open ? setOpen(false) : openMenuPopover(!canUpdate || !onUpdate))}
      >
        <span>{triggerLabel}</span>
        <ChevronDown className="h-3 w-3 opacity-70" />
      </Button>

      {open && (
        <FloatLayer
          anchor={triggerRef}
          side="bottom"
          align="end"
          onClose={() => {
            setOpen(false)
            setNamingNew(false)
          }}
          className={cn(FLOAT_PANEL, 'flex w-72 flex-col gap-1.5 p-2 phone:w-full')}
        >
          {onUpdate && (
            <button
              type="button"
              disabled={!canUpdate || busy}
              title={overwriteTitle}
              onClick={() => {
                setOpen(false)
                setNamingNew(false)
                onUpdate()
              }}
              className={cn(
                'flex w-full items-start gap-2 border px-2.5 py-2 text-left transition-colors',
                canUpdate && !busy
                  ? 'border-line/50 tone-well-70 text-ink hover:border-accent hover:text-accent cursor-pointer'
                  : 'border-line/30 tone-well-40 text-faint opacity-60 cursor-not-allowed'
              )}
            >
              <Save className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-ui text-[11.5px] font-semibold">
                  {canUpdate ? `Save "${current}"` : 'Save Current'}
                </span>
                <span className="block text-[10px] text-dim">
                  {canUpdate ? `Update this ${noun} in place` : isBuiltin ? `Built-in ${noun} (read-only)` : 'Not saved to vault yet'}
                </span>
              </span>
            </button>
          )}

          {!namingNew ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => setNamingNew(true)}
              className="flex w-full items-start gap-2 border border-line/50 tone-well-70 px-2.5 py-2 text-left text-ink transition-colors hover:border-accent hover:text-accent cursor-pointer"
            >
              <CopyPlus className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block font-ui text-[11.5px] font-semibold">Save as New…</span>
                <span className="block text-[10px] text-dim">Create a separate copy under a new name</span>
              </span>
            </button>
          ) : (
            <div className="flex flex-col gap-2 border border-accent/45 tone-well-70 p-2">
              <span className="type-label text-dim">Save as New</span>
              <Input
                ref={inputRef}
                data-roomy="off"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    submitNew()
                  }
                }}
                placeholder={defaultNew}
                className="h-7 text-[11.5px]"
              />
              <div className="flex items-center justify-end gap-1.5">
                <Button size="sm" variant="ghost" onClick={() => (onUpdate && canUpdate ? setNamingNew(false) : setOpen(false))}>
                  Cancel
                </Button>
                <Button size="sm" variant="primary" icon={<CopyPlus className="h-3.5 w-3.5" />} onClick={submitNew}>
                  Save New
                </Button>
              </div>
            </div>
          )}
        </FloatLayer>
      )}
    </div>
  )
}
