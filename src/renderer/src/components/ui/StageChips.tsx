import type { MouseEvent, ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { Pressable } from './Pressable'

/** A row of chips that sits on the thing it acts on (a standee, a footprint, a point). */
export function StageChips({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div data-canvas-ui onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.stopPropagation()} className={cn('z-20 flex flex-wrap items-center justify-center gap-1', className)}>
      {children}
    </div>
  )
}

/**
 * One chip on a thing on stage: a small labelled action or toggle. `on` shows it is set; `solid` fills it.
 * Without `onClick` it is plain, for use as a `Popover` trigger.
 */
export function StageChip({
  icon,
  label,
  title,
  on = false,
  solid = false,
  danger = false,
  disabled = false,
  onClick,
  className
}: {
  icon?: ReactNode
  label?: ReactNode
  title?: string
  on?: boolean
  solid?: boolean
  danger?: boolean
  disabled?: boolean
  onClick?: (e: MouseEvent) => void
  className?: string
}) {
  const look = cn(
    'inline-flex h-5 shrink-0 items-center justify-center gap-0.5 border font-ui text-[9.5px] font-semibold shadow [&_svg]:h-2.5 [&_svg]:w-2.5',
    label ? 'px-1.5' : 'w-5',
    disabled
      ? 'cursor-default border-line/40 tone-panel-95 text-faint'
      : on
        ? solid
          ? 'cursor-pointer border-accent bg-accent text-on-accent'
          : 'cursor-pointer border-accent bg-accent/20 text-accent'
        : cn('cursor-pointer border-line/60 tone-panel-95 text-dim', danger ? 'hover:border-alert hover:text-alert' : 'hover:border-accent hover:text-accent'),
    className
  )
  const body = (
    <>
      {icon}
      {label}
    </>
  )
  if (!onClick)
    return (
      <span title={title} className={look}>
        {body}
      </span>
    )
  return (
    <Pressable
      inline
      title={title}
      aria-disabled={disabled}
      onClick={(e) => {
        e.stopPropagation()
        if (!disabled) onClick(e)
      }}
      className={look}
    >
      {body}
    </Pressable>
  )
}
