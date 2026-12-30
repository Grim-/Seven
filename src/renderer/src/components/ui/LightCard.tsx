import type { HTMLAttributes, KeyboardEvent } from 'react'
import { cn } from '../../lib/cn'
import { pointerLight } from '../../lib/pointerLight'

/**
 * A pressable card lit from wherever the pointer is: a glow and a bright edge follow it, and with
 * `tilt` the card leans towards it. `on` keeps it lit. It may hold its own buttons.
 */
export function LightCard({
  on = false,
  tilt = false,
  onPress,
  className,
  children,
  ...rest
}: { on?: boolean; tilt?: boolean; onPress: () => void } & Omit<HTMLAttributes<HTMLDivElement>, 'onClick' | 'onKeyDown' | 'onPointerMove'>) {
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return
    e.preventDefault()
    onPress()
  }
  return (
    <div
      role="button"
      tabIndex={0}
      {...rest}
      {...pointerLight}
      data-on={on}
      data-tilt={tilt}
      onClick={onPress}
      onKeyDown={keys}
      className={cn('light cursor-pointer border outline-none', on ? 'border-accent/60' : 'border-line/50', className)}
    >
      {children}
    </div>
  )
}
