import type { MouseEventHandler, PointerEventHandler } from 'react'
import { cn } from '../../lib/cn'
import { TONE_COLOR } from './portTones'
import type { GraphPortShape, GraphPortTone } from './types'

/**
 * Inline 11×11 socket silhouette glyph for port legends and menus:
 * - `'flow'` (`▶`): directional execution chevron
 * - `'collection'` (`◆`): diamond for groups, lists, maps, and per-cell fields
 * - `'value'` (`●`): circle for single values and references
 */
export function PortSocketGlyph({
  shape = 'value',
  tone = 'default',
  filled = true,
  className
}: {
  shape?: GraphPortShape
  tone?: GraphPortTone
  filled?: boolean
  className?: string
}) {
  const color = TONE_COLOR[tone]
  const fill = filled ? color : 'var(--color-bg)'
  return (
    <svg viewBox="0 0 16 16" className={cn('h-3 w-3 shrink-0 overflow-visible', className)} aria-hidden>
      {shape === 'flow' ? (
        <path d="M 2.2 2.5 L 9.6 2.5 L 14.5 8 L 9.6 13.5 L 2.2 13.5 Z" fill={fill} stroke={color} strokeWidth={2} strokeLinejoin="round" />
      ) : shape === 'collection' ? (
        <path d="M 8 1.6 L 14.4 8 L 8 14.4 L 1.6 8 Z" fill={fill} stroke={color} strokeWidth={2} strokeLinejoin="round" />
      ) : (
        <circle cx={8} cy={8} r={5.6} fill={fill} stroke={color} strokeWidth={2} />
      )}
    </svg>
  )
}

/**
 * Interactive port socket mounted on the left (input) or right (output) edge of a node card.
 * Shape communicates role (`flow` chevron, `value` circle, `collection` diamond); tone communicates family.
 */
export function PortSocket({
  side,
  shape = 'value',
  tone = 'default',
  wired,
  top,
  title,
  child = false,
  preset = false,
  dropHover = false,
  compatible = false,
  dimmed = false,
  onPointerDown,
  onContextMenu
}: {
  side: 'in' | 'out'
  shape?: GraphPortShape
  tone?: GraphPortTone
  wired: boolean
  top: number
  title: string
  child?: boolean
  preset?: boolean
  dropHover?: boolean
  /** Highlighted during wire drag as a valid target for the drafted wire. */
  compatible?: boolean
  /** Faded during wire drag because the drafted wire cannot connect here. */
  dimmed?: boolean
  onPointerDown?: PointerEventHandler<HTMLButtonElement>
  onContextMenu?: MouseEventHandler<HTMLButtonElement>
}) {
  const stroke = dropHover ? 'var(--color-ok)' : wired && tone === 'default' ? 'var(--color-ink)' : TONE_COLOR[tone]
  const fill = dropHover ? 'var(--color-ok)' : wired ? stroke : 'var(--color-bg)'

  return (
    <button
      type="button"
      data-canvas-ui
      title={title}
      style={{ top }}
      onPointerDown={onPointerDown}
      onContextMenu={onContextMenu}
      className={cn(
        'group/socket pointer-events-auto absolute z-20 flex h-4 w-4 items-center justify-center transition-all',
        side === 'in' ? '-left-[8px]' : '-right-[8px] cursor-crosshair',
        child && 'scale-75',
        dropHover && 'scale-125',
        !dropHover && compatible && 'scale-115 ring-2 ring-ok/70',
        dimmed && 'pointer-events-none opacity-20',
        !dimmed && !wired && preset && !compatible && 'opacity-55 hover:opacity-100',
        !dimmed && (side === 'out' ? 'hover:scale-125' : wired ? 'cursor-pointer hover:scale-110' : '')
      )}
    >
      <svg viewBox="0 0 16 16" className="h-4 w-4 overflow-visible drop-shadow-sm" aria-hidden>
        {shape === 'flow' ? (
          <path
            d="M 2 2.4 L 9.6 2.4 L 14.6 8 L 9.6 13.6 L 2 13.6 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={2.1}
            strokeLinejoin="round"
            className={cn(
              'transition-colors',
              wired && !dropHover && tone !== 'alert' && 'group-hover/socket:fill-[var(--color-alert)] group-hover/socket:stroke-[var(--color-alert)]',
              !wired && !dropHover && 'group-hover/socket:fill-current'
            )}
            style={!wired && !dropHover ? { color: stroke } : undefined}
          />
        ) : shape === 'collection' ? (
          <path
            d="M 8 1.5 L 14.5 8 L 8 14.5 L 1.5 8 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={2.1}
            strokeLinejoin="round"
            className={cn(
              'transition-colors',
              wired && !dropHover && 'group-hover/socket:fill-[var(--color-alert)] group-hover/socket:stroke-[var(--color-alert)]',
              !wired && !dropHover && 'group-hover/socket:fill-current'
            )}
            style={!wired && !dropHover ? { color: stroke } : undefined}
          />
        ) : (
          <circle
            cx={8}
            cy={8}
            r={5.8}
            fill={fill}
            stroke={stroke}
            strokeWidth={2.1}
            className={cn(
              'transition-colors',
              wired && !dropHover && 'group-hover/socket:fill-[var(--color-alert)] group-hover/socket:stroke-[var(--color-alert)]',
              !wired && !dropHover && 'group-hover/socket:fill-current'
            )}
            style={!wired && !dropHover ? { color: stroke } : undefined}
          />
        )}
      </svg>
    </button>
  )
}
