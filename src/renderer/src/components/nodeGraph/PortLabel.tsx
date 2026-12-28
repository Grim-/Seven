import { ChevronDown, ChevronRight, Minus, Pin } from 'lucide-react'
import { cn } from '../../lib/cn'
import type { GraphPort } from './types'

/** Builds a clear, plain-English tooltip explaining a port's name, expected type, description, and unwired fallback. */
export function formatPortTooltip(port: GraphPort, side: 'in' | 'out'): string {
  const head = port.typeLabel && port.typeLabel.toLowerCase() !== port.label.toLowerCase() ? `${port.label} (${port.typeLabel})` : port.label
  const lines = [head]
  if (port.hint) lines.push(port.hint)
  else if (port.typeLabel) lines.push(side === 'in' ? `Takes: ${port.typeLabel}` : `Outputs: ${port.typeLabel}`)
  if (side === 'in' && port.defaultNote) lines.push(port.defaultNote)
  return lines.join('\n')
}

/** True when showing a quiet inline type cue clarifies a wire-only port without repeating its own label. */
function showTypeCue(port: GraphPort, side: 'in' | 'out'): boolean {
  if (port.child || port.flow === 'event' || port.shape === 'flow' || !port.typeLabel) return false
  if (side === 'in' && port.editor) return false
  const a = port.label.trim().toLowerCase()
  const b = port.typeLabel.trim().toLowerCase()
  return a !== b && !a.includes(b) && !b.includes(a)
}

/** A port row's label: indented when a sub-port, a chevron when it unfolds, a remove button when dynamic, a pin when it can be exposed. */
export function PortLabel({
  port,
  side,
  onToggle,
  onRemove,
  onExpose,
  faded = false
}: {
  port: GraphPort
  side: 'in' | 'out'
  onToggle?: () => void
  onRemove?: () => void
  /** Toggles `GraphPort.exposed`; the pin shows on hover, and always while exposed. */
  onExpose?: () => void
  /** Drawn dimmed: an input that already has a value of its own (`GraphPort.preset`) and nothing wired. */
  faded?: boolean
}) {
  const pin = onExpose && !port.child && (
    <button
      type="button"
      data-canvas-ui
      title={port.exposed ? `Stop showing "${port.label}" on Subgraph nodes` : `Show "${port.label}" on Subgraph nodes that run this graph`}
      onPointerDown={(e) => {
        e.stopPropagation()
        onExpose()
      }}
      className={cn(
        'flex h-4 w-4 shrink-0 items-center justify-center cursor-pointer transition-opacity',
        port.exposed ? 'text-accent' : 'text-faint opacity-0 group-hover/port:opacity-100 hover:text-accent'
      )}
    >
      <Pin className={cn('h-3 w-3', port.exposed && 'fill-current')} />
    </button>
  )
  const Chevron = port.expanded ? ChevronDown : ChevronRight
  const remove = port.removable && onRemove && (
    <button
      type="button"
      data-canvas-ui
      title={`Remove "${port.label}"`}
      onPointerDown={(e) => {
        e.stopPropagation()
        onRemove()
      }}
      className="flex h-4 w-4 shrink-0 items-center justify-center text-faint opacity-0 transition-opacity group-hover/port:opacity-100 hover:text-alert cursor-pointer"
    >
      <Minus className="h-3 w-3" />
    </button>
  )
  const toggle = port.expandable && onToggle && (
    <button
      type="button"
      data-canvas-ui
      title={port.expanded ? `Fold "${port.label}"` : `Unfold "${port.label}" into its parts`}
      onPointerDown={(e) => {
        e.stopPropagation()
        onToggle()
      }}
      className="flex h-4 w-4 shrink-0 items-center justify-center text-faint hover:text-accent cursor-pointer"
    >
      <Chevron className="h-3 w-3" />
    </button>
  )
  const tooltip = formatPortTooltip(port, side)
  const cue = showTypeCue(port, side)
  return (
    <div className={cn('flex min-w-0 items-center gap-1', side === 'out' && 'shrink-0', port.child && (side === 'in' ? 'pl-3' : 'pr-3'))}>
      {side === 'out' && remove}
      {side === 'out' && pin}
      {side === 'out' && toggle}
      {side === 'out' && cue && <span className="truncate font-ui text-[9px] text-faint">{port.typeLabel}</span>}
      <span
        title={tooltip}
        className={cn('truncate font-ui font-semibold', port.child ? 'text-[9.5px] text-dim' : 'text-[10.5px] text-ink/90', faded && 'opacity-55')}
      >
        {port.label}
      </span>
      {side === 'in' && cue && <span className="truncate font-ui text-[9px] text-faint">{port.typeLabel}</span>}
      {side === 'in' && toggle}
      {side === 'in' && pin}
      {side === 'in' && remove}
    </div>
  )
}
