import { GripVertical, Unlink, X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { openMenu, type MenuItem } from '../ui'
import { NODE_PORT_ROW_HEIGHT } from './layout'

/**
 * One draggable step row inside an `ordered` output port's vertical step grid on a node card.
 * Dragging up or down across the grid reorders execution and auto-arranges the connected child nodes.
 */
export function OrderedStepRow({
  stepIndex,
  stepCount,
  targetTitle,
  isDragging,
  dropIndicator,
  onStartDrag,
  onSelectTarget,
  onMoveToBoundary,
  onDisconnect
}: {
  stepIndex: number
  stepCount: number
  targetTitle: string
  isDragging: boolean
  dropIndicator: 'above' | 'below' | null
  onStartDrag: (e: React.PointerEvent) => void
  onSelectTarget: () => void
  onMoveToBoundary?: (where: 'top' | 'bottom') => void
  onDisconnect: () => void
}) {
  return (
    <div
      data-canvas-ui
      style={{ height: NODE_PORT_ROW_HEIGHT - 2 }}
      title={`Step ${stepIndex + 1}: ${targetTitle} · Drag up or down to change run order, click to select`}
      onPointerDown={onStartDrag}
      onContextMenu={(e) => {
        e.preventDefault()
        e.stopPropagation()
        const items: MenuItem[] = [
          {
            label: `Select "${targetTitle}"`,
            onSelect: onSelectTarget
          },
          ...(onMoveToBoundary && stepCount > 1
            ? [
                ...(stepIndex > 0 ? [{ label: 'Move to First Step', onSelect: () => onMoveToBoundary('top') }] : []),
                ...(stepIndex < stepCount - 1 ? [{ label: 'Move to Last Step', onSelect: () => onMoveToBoundary('bottom') }] : [])
              ]
            : []),
          { label: '', separator: true },
          {
            label: `Remove Step ${stepIndex + 1} ("${targetTitle}")`,
            icon: <Unlink className="h-3.5 w-3.5 text-alert" />,
            danger: true,
            onSelect: onDisconnect
          }
        ]
        openMenu(e, `Step ${stepIndex + 1} · ${targetTitle}`, items)
      }}
      className={cn(
        'group/step relative ml-1 flex w-full min-w-0 items-center gap-1.5 border border-line/40 tone-well-60 px-1.5 transition-colors cursor-grab active:cursor-grabbing',
        isDragging ? 'border-accent tone-panel-80 opacity-65' : 'hover:border-accent/60 hover:tone-panel-60',
        dropIndicator === 'above' && 'border-t-2 border-t-accent',
        dropIndicator === 'below' && 'border-b-2 border-b-accent'
      )}
    >
      <GripVertical className="h-3 w-3 shrink-0 text-faint group-hover/step:text-accent" />
      <span className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center bg-accent/15 px-1 font-data text-[9.5px] font-bold text-accent">
        {stepIndex + 1}
      </span>
      <span className="min-w-0 flex-1 truncate font-ui text-[10.5px] font-semibold text-ink">{targetTitle}</span>
      <button
        type="button"
        data-canvas-ui
        title={`Remove "${targetTitle}" from sequence`}
        onPointerDown={(e) => {
          e.stopPropagation()
          onDisconnect()
        }}
        className="flex h-4 w-4 shrink-0 items-center justify-center text-faint opacity-0 transition-opacity group-hover/step:opacity-100 hover:text-alert cursor-pointer"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  )
}
