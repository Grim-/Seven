import { toolKeyLabel } from './toolRegistry'
import type { ReactNode } from 'react'
import { Redo2, Undo2, X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { CanvasDockBar } from './CanvasDockBar'
import { useCanvasEditor, useCanvasEditorStore } from './store'
import type { CanvasHistory, CanvasToolDef } from './types'

export type CanvasToolbarProps = {
  /** Unique toolbar ID inside this editor (persisted via `useViewPlace`). */
  toolbarId?: string
  tools: readonly CanvasToolDef[]
  /** Optional contextual options strip rendered right below the active horizontal bar. */
  optionsBar?: ReactNode
  /** Optional dropdown panel (e.g. Stamp picker) — keeping it open pins hover-reveal open. */
  dropdown?: ReactNode
  dropdownOpen?: boolean
  history?: CanvasHistory
  onSelectTool?: (toolId: string) => void
  className?: string
}

/**
 * Movable, Dockable, Lockable, Single-Icon Collapsed + Hover-Reveal Canvas Toolbar.
 * Built directly on the shared `CanvasDockBar` primitive and wired to `CanvasEditorStore`.
 */
export function CanvasToolbar({
  toolbarId = 'primary',
  tools,
  optionsBar,
  dropdown,
  dropdownOpen = false,
  history,
  onSelectTool,
  className
}: CanvasToolbarProps) {
  const store = useCanvasEditorStore()
  const editorId = useCanvasEditor((s) => s.editorId)
  const fsm = useCanvasEditor((s) => s.fsm)

  const activeToolId = fsm.kind === 'tool_active' ? fsm.toolId : 'select'
  const activeTool = tools.find((t) => t.id === activeToolId) ?? tools[0]
  const activeStage =
    fsm.kind === 'tool_active' && activeTool?.stages?.length
      ? activeTool.stages[fsm.stage]
      : undefined

  const handleSelectTool = (toolId: string) => {
    if (onSelectTool) {
      onSelectTool(toolId)
    } else {
      store.getState().enterTool(toolId)
    }
  }

  return (
    <CanvasDockBar
      storageKey={`canvasToolbar.${editorId}.${toolbarId}`}
      title="Toolbar"
      defaultDock="top"
      collapsedIcon={activeTool?.icon}
      collapsedTitle={`${activeTool?.label ?? 'Tools'} — hover to expand toolbar`}
      optionsBar={optionsBar}
      dropdown={dropdown}
      dropdownOpen={dropdownOpen}
      onLayoutChange={(next) => store.getState().setToolbarLayout(toolbarId, next)}
      onContextMenuIntercept={(e) => {
        if (fsm.kind === 'tool_active') {
          e.preventDefault()
          e.stopPropagation()
          store.getState().stepBackToolStage()
          return true
        }
        return false
      }}
      statusBanner={
        fsm.kind === 'tool_active' && activeTool?.stages && activeStage ? (
          <div className="pointer-events-auto flex items-center gap-2 border border-accent/60 tone-panel-95 px-2.5 py-1 text-[11px] text-ink shadow-panel">
            <span className="font-data text-[10px] font-bold text-accent">
              {fsm.stage + 1}/{activeTool.stages.length}
            </span>
            <span className="font-semibold text-ink">{activeStage.label}</span>
            {activeStage.hint && <span className="text-dim">· {activeStage.hint}</span>}
            <span className="text-[10px] text-faint">· Right-click / Esc steps back</span>
            <button
              type="button"
              onClick={() => store.getState().exitTool()}
              title="Cancel tool"
              className="ml-1 text-dim hover:text-ink cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ) : undefined
      }
      trailingControls={
        history ? (
          <div className="flex items-center">
            <button
              type="button"
              disabled={!history.canUndo}
              onClick={() => history.undo()}
              title="Undo (Ctrl+Z)"
              className="flex h-8 w-7 items-center justify-center text-dim hover:text-ink disabled:opacity-35 cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!history.canRedo}
              onClick={() => history.redo()}
              title="Redo (Ctrl+Shift+Z)"
              className="flex h-8 w-7 items-center justify-center border-r border-line/35 text-dim hover:text-ink disabled:opacity-35 cursor-pointer"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : undefined
      }
      className={cn('z-20', className)}
    >
      {({ vertical }) => (
        <div className={cn('flex', vertical ? 'flex-col' : 'flex-row items-center')}>
          {tools.map((t, idx) => {
            const active = activeToolId === t.id
            const prevGroup = idx > 0 ? tools[idx - 1].group : t.group
            const groupBreak = idx > 0 && prevGroup !== t.group
            return (
              <button
                key={t.id}
                type="button"
                title={toolKeyLabel(t) ? `${t.label} (${toolKeyLabel(t)})` : t.label}
                onClick={() => handleSelectTool(t.id)}
                className={cn(
                  'flex h-8 items-center gap-1.5 px-2.5 transition-colors cursor-pointer',
                  vertical ? 'border-b border-line/35' : 'border-r border-line/35',
                  groupBreak && (vertical ? 'border-t-2 border-t-line/70' : 'border-l-2 border-l-line/70'),
                  active
                    ? 'bg-accent/20 text-accent shadow-[inset_0_-2px_0_var(--color-accent)]'
                    : 'text-dim hover:bg-ink/[0.06] hover:text-ink'
                )}
              >
                {t.icon && <span className="flex h-3.5 w-3.5 items-center [&>svg]:h-3.5 [&>svg]:w-3.5">{t.icon}</span>}
                <span className="font-label text-[10px] font-bold caps-5">{t.label}</span>
              </button>
            )
          })}
        </div>
      )}
    </CanvasDockBar>
  )
}
