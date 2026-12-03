import { useEffect } from 'react'
import { Check, Crosshair, RotateCcw, X } from 'lucide-react'
import { cn } from '../../../lib/cn'
import { useTargeting } from './targetingStore'

export interface TargetingConfirmBarProps {
  /** Maps a target id to its display name. */
  nameOf: (id: string) => string
  /** Optional total preview targets for cleave/group confirmation. */
  previewIds?: readonly string[]
  /** Called when the user confirms the current target list. */
  onConfirm: (targetIds: string[]) => void
  className?: string
}

/**
 * Shared BG3-style targeting bar for both BattleView and ExploreView:
 * - Shows ability name, mode hint, picked target chips (click to unpick), and Confirm / Cancel buttons
 * - Supports `Enter` to confirm and `Escape` to cancel
 */
export function TargetingConfirmBar({ nameOf, previewIds, onConfirm, className }: TargetingConfirmBarProps) {
  const session = useTargeting((s) => s.session)
  const unpickTarget = useTargeting((s) => s.unpickTarget)
  const clearPicks = useTargeting((s) => s.clearPicks)
  const cancel = useTargeting((s) => s.cancel)

  const effectiveIds =
    session?.spec.mode === 'group'
      ? [...(previewIds ?? [])]
      : session?.spec.mode === 'cleave'
        ? [...(previewIds ?? [])]
        : session?.spec.mode === 'single' && previewIds?.length
          ? [...previewIds]
          : (session?.selectedIds ?? [])

  const canConfirm =
    Boolean(session) &&
    (session!.spec.mode === 'multi'
      ? session!.selectedIds.length > 0
      : session!.spec.mode === 'group'
        ? effectiveIds.length > 0
        : session!.spec.mode === 'single' || session!.spec.mode === 'cleave'
          ? effectiveIds.length > 0
          : false)

  useEffect(() => {
    if (!session) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target
      if (t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return
      if (e.key === 'Escape') {
        e.preventDefault()
        cancel()
      } else if (e.key === 'Enter' && canConfirm) {
        e.preventDefault()
        onConfirm(effectiveIds)
        cancel()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [session, canConfirm, effectiveIds, onConfirm, cancel])

  if (!session) return null

  const { spec } = session
  const hint =
    spec.mode === 'multi'
      ? spec.allowRepeat
        ? `Pick up to ${spec.count} (${session.selectedIds.length}/${spec.count}) · click to add, right-click to undo`
        : `Pick up to ${spec.count} (${session.selectedIds.length}/${spec.count}) · click to toggle`
      : spec.mode === 'cleave'
        ? `Click a target to hit them + neighbours (up to ${spec.count})`
        : spec.mode === 'group'
          ? `Targets all valid ${spec.side === 'ally' ? 'allies' : spec.side === 'enemy' ? 'enemies' : 'combatants'} (${effectiveIds.length})`
          : `Click a ${spec.side === 'ally' ? 'party member' : spec.side === 'enemy' ? 'hostile' : 'target'}`

  return (
    <div
      className={cn(
        'pointer-events-auto flex flex-wrap items-center gap-2 border border-accent/80 tone-panel-95 px-3 py-1.5 font-ui shadow-[0_10px_28px_color-mix(in_srgb,var(--color-shade)_80%,transparent)] backdrop-blur-[calc(var(--panel-blur)*1.5)]',
        className
      )}
    >
      <div className="flex items-center gap-1.5 text-[11px] font-bold text-accent">
        <Crosshair className="h-3.5 w-3.5 animate-pulse" />
        <span>{session.abilityLabel}</span>
      </div>

      <span className="text-[10.5px] text-dim">{hint}</span>

      {spec.mode === 'multi' && session.selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 border-l border-line/50 pl-2">
          {session.selectedIds.map((id, i) => (
            <button
              key={`${id}-${i}`}
              type="button"
              onClick={() => unpickTarget(id)}
              title="Click to remove this target"
              className="flex items-center gap-1 border border-accent/60 bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold text-ink hover:border-alert hover:bg-alert/15 hover:text-alert transition-colors cursor-pointer"
            >
              <span className="text-[9px] text-accent">{i + 1}</span>
              <span className="max-w-[90px] truncate">{nameOf(id)}</span>
              <X className="h-2.5 w-2.5 opacity-70" />
            </button>
          ))}
        </div>
      )}

      <div className="ml-auto flex items-center gap-1.5">
        {spec.mode === 'multi' && session.selectedIds.length > 0 && (
          <button
            type="button"
            onClick={clearPicks}
            title="Clear selected targets"
            className="flex items-center gap-1 border border-line/50 tone-well-80 px-2 py-0.5 text-[10px] text-dim hover:border-line hover:text-ink transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Clear</span>
          </button>
        )}

        {canConfirm && (
          <button
            type="button"
            onClick={() => {
              onConfirm(effectiveIds)
              cancel()
            }}
            className="flex items-center gap-1 border border-accent bg-accent px-2.5 py-0.5 text-[10.5px] font-bold text-on-accent hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Check className="h-3 w-3" />
            <span>
              Confirm{spec.mode === 'multi' ? ` (${session.selectedIds.length}/${spec.count})` : ''} [Enter]
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={cancel}
          title="Cancel targeting (Esc)"
          className="flex items-center gap-1 border border-line/50 tone-well-80 px-2 py-0.5 text-[10px] text-faint hover:border-alert hover:text-alert transition-colors cursor-pointer"
        >
          <X className="h-3 w-3" />
          <span>Esc</span>
        </button>
      </div>
    </div>
  )
}
