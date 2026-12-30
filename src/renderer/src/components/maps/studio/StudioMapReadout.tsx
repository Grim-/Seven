import { Redo2, Undo2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { TOOL_BUTTON, toolButtonLook } from '../../canvasEditor'
import { cn } from '../../../lib/cn'
import { useStore } from 'zustand'
import { useHistorySteps } from '../../../lib/commandHistory'
import { SaveState } from '../../ui'
import type { SavedDraft } from '../useSavedDraft'
import type { AnyStudioMap } from './useStudioMap'

const STEP = cn(TOOL_BUTTON, toolButtonLook(false), 'w-6 justify-center px-0 disabled:opacity-30 touch:h-10 touch:w-10')

/** Undo and redo for a map studio's top bar, in line with its other buttons. */
export function StudioMapHistory({ studio }: { studio: Pick<AnyStudioMap, 'history'> }) {
  const { history } = studio
  const { canUndo, canRedo } = useHistorySteps(history)
  return (
    <>
      <button type="button" disabled={!canUndo} onClick={() => history.undo()} title="Undo (Ctrl+Z)" className={STEP}>
        <Undo2 className="h-3.5 w-3.5" />
      </button>
      <button type="button" disabled={!canRedo} onClick={() => history.redo()} title="Redo (Ctrl+Shift+Z)" className={STEP}>
        <Redo2 className="h-3.5 w-3.5" />
      </button>
    </>
  )
}

/** How a map studio's saving stands, for its top bar. */
export function DraftSaveState({ saving }: Pick<SavedDraft<unknown>, 'saving'>) {
  const { status, error } = useStore(saving)
  return <SaveState status={status} error={error} />
}

/** A map studio's readout for its bottom-left corner: how far in it is zoomed, how big the map layer is, and what the studio adds. */
export function StudioMapReadout({ studio, children }: { studio: Pick<AnyStudioMap, 'zoom' | 'mapLayer'>; children?: ReactNode }) {
  const { zoom, mapLayer } = studio
  return (
    <div className="pointer-events-none flex h-7 items-center gap-2 border border-line/60 tone-panel-90 px-2.5 font-data text-[10px] text-dim shadow-panel">
      <strong className="text-ink">{Math.round(zoom * 100)}%</strong>
      <span className="text-line/70">·</span>
      <strong className="text-secondary-ink">
        {mapLayer?.area.columns ?? 0}×{mapLayer?.area.rows ?? 0}
      </strong>
      {children}
    </div>
  )
}
