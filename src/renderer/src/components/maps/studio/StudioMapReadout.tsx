import { Redo2, Undo2 } from 'lucide-react'
import type { ReactNode } from 'react'
import type { AnyStudioMap } from './useStudioMap'

const STEP = 'flex h-7 w-7 items-center justify-center text-dim hover:text-ink disabled:opacity-30 cursor-pointer touch:h-10 touch:w-10'

/** The left of a map studio's bar: undo and redo, how far in it is zoomed, how big the map layer is, and what the studio adds. */
export function StudioMapReadout({ studio, children }: { studio: Pick<AnyStudioMap, 'history' | 'zoom' | 'mapLayer'>; children?: ReactNode }) {
  const { history, zoom, mapLayer } = studio
  return (
    <div className="pointer-events-auto flex items-center gap-1.5">
      <div className="flex items-center divide-x divide-line/40 border border-line/60 tone-panel-90 shadow-panel">
        <button type="button" disabled={!history.canUndo} onClick={history.undo} title="Undo (Ctrl+Z)" className={STEP}>
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button type="button" disabled={!history.canRedo} onClick={history.redo} title="Redo (Ctrl+Shift+Z)" className={STEP}>
          <Redo2 className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="pointer-events-none flex h-7 items-center gap-2 border border-line/60 tone-panel-90 px-2.5 font-data text-[10px] text-dim shadow-panel">
        <strong className="text-ink">{Math.round(zoom * 100)}%</strong>
        <span className="text-line/70">·</span>
        <strong className="text-secondary-ink">
          {mapLayer?.area.columns ?? 0}×{mapLayer?.area.rows ?? 0}
        </strong>
        {children}
      </div>
    </div>
  )
}
