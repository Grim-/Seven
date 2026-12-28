import { useMemo } from 'react'
import { Plus, Unlink } from 'lucide-react'
import { CascadingPickerMenu, type CascadingPickerItem } from '../ui'
import type { Point2D } from '../canvasEditor'
import type { GraphNodeTemplate } from './types'
import { TONE_COLOR } from './portTones'

export interface QuickSpawnMenuState {
  screenX: number
  screenY: number
  worldPt: Point2D
  connectFrom?: { nodeId: string; portId: string; existingEdgeId?: string }
  /** When set, picking a node creates a brand-new dynamic output port on `nodeId` AND spawns + wires the new node! */
  addDynamicFrom?: { nodeId: string }
}

/**
 * Cursor-anchored cascading hierarchical + auto-focused searchable Add Node menu for NodeGraphEditor.
 * Powered by the shared `CascadingPickerMenu`.
 */
export function NodeSpawnMenu({
  state,
  stageRef,
  templates,
  onDisconnectExisting,
  onAddEmptyPin,
  onPick,
  onClose
}: {
  state: QuickSpawnMenuState
  stageRef: React.RefObject<HTMLDivElement | null>
  templates: readonly GraphNodeTemplate[]
  onDisconnectExisting?: () => void
  onAddEmptyPin?: () => void
  onPick: (template: GraphNodeTemplate) => void
  onClose: () => void
}) {
  const items = useMemo<CascadingPickerItem[]>(
    () =>
      templates.map((tpl) => ({
        id: tpl.id ?? tpl.kind,
        label: tpl.label,
        description: tpl.description,
        group: tpl.group?.trim() || 'Nodes',
        groupOrder: tpl.groupOrder,
        subgroup: tpl.subgroup?.trim() || 'General',
        tone: TONE_COLOR[tpl.tone ?? 'default'],
        icon: tpl.icon ?? <Plus className="h-3.5 w-3.5" />
      })),
    [templates]
  )

  const menuW = 236
  const flyoutW = 304
  const menuMaxH = 400
  const rect = stageRef.current?.getBoundingClientRect()
  const stageW = rect?.width ?? 960
  const stageH = rect?.height ?? 640
  const left = Math.max(8, Math.min(state.screenX, Math.max(8, stageW - 320 - 12)))
  const top = Math.max(8, Math.min(state.screenY, Math.max(8, stageH - menuMaxH - 12)))
  const flipFlyoutLeft = left + menuW + flyoutW + 14 > stageW

  const title = state.addDynamicFrom
    ? 'Add Output & Connect'
    : state.connectFrom
      ? 'Connect to Node'
      : 'Add Node'

  const headerExtra =
    onDisconnectExisting || onAddEmptyPin ? (
      <>
        {onDisconnectExisting && (
          <button
            type="button"
            onClick={onDisconnectExisting}
            className="flex h-6 items-center justify-center gap-1.5 border border-alert/50 bg-alert/12 font-ui text-[10.5px] font-semibold text-alert hover:bg-alert/20 cursor-pointer"
          >
            <Unlink className="h-3 w-3" />
            Disconnect wire
          </button>
        )}
        {onAddEmptyPin && (
          <button
            type="button"
            onClick={onAddEmptyPin}
            className="flex h-6 items-center justify-center gap-1.5 border border-tint-cyan/50 bg-tint-cyan/12 font-ui text-[10.5px] font-semibold text-tint-cyan hover:bg-tint-cyan/20 cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            Add empty output pin
          </button>
        )}
      </>
    ) : undefined

  return (
    <div
      data-canvas-ui
      style={{ left, top }}
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault()
        e.stopPropagation()
      }}
      className="absolute z-50"
    >
      <CascadingPickerMenu
        title={title}
        placeholder="Type to search nodes…"
        emptyText="No matching nodes."
        items={items}
        headerExtra={headerExtra}
        resetKey={state}
        flipLeft={flipFlyoutLeft}
        maxHeight={menuMaxH}
        onPick={(id) => {
          const template = templates.find((t) => (t.id ?? t.kind) === id)
          if (template) onPick(template)
        }}
        onClose={onClose}
      />
    </div>
  )
}
