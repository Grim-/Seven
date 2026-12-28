import { cn } from '../../lib/cn'
import type { MenuItem } from '../ui'

/** A column of square camera buttons, one per item (its icon, with its label and key as the tooltip). The same items can go in a right-click menu. */
export function CameraButtons({ items, className }: { items: readonly MenuItem[]; className?: string }) {
  return (
    <div className={cn('flex flex-col divide-y divide-line/50 border border-line/60 tone-panel-85', className)}>
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          title={item.hint ? `${item.label} (${item.hint})` : item.label}
          aria-label={item.label}
          disabled={item.disabled}
          onClick={item.onSelect}
          className="flex h-7 w-7 items-center justify-center text-accent hover:bg-accent/10 disabled:text-faint disabled:hover:bg-transparent [&>svg]:h-3.5 [&>svg]:w-3.5 touch:h-10 touch:w-10"
        >
          {item.icon}
        </button>
      ))}
    </div>
  )
}
