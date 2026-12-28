import type { MouseEvent } from 'react'
import { ChevronDown } from 'lucide-react'
import { Button, type ButtonSize, type ButtonVariant } from './Button'
import { openMenu, type MenuItem } from './ContextMenu'

/** Opens the menu under the element clicked, lined up with its left edge. */
function openBelow(event: MouseEvent<HTMLElement>, title: string, items: MenuItem[]) {
  const box = event.currentTarget.getBoundingClientRect()
  openMenu({ preventDefault: () => event.preventDefault(), stopPropagation: () => event.stopPropagation(), clientX: box.left, clientY: box.bottom }, title, items)
}

/**
 * A button for several ways of doing one thing: the first item runs on click, and the arrow (or a right-click) opens
 * every item as a menu. With one item it is a plain button.
 */
export function SplitButton({ items, title, variant = 'primary', size = 'sm', disabled }: { items: MenuItem[]; title: string; variant?: ButtonVariant; size?: ButtonSize; disabled?: boolean }) {
  const [main] = items
  if (!main) return null
  const more = items.length > 1
  return (
    <span className="inline-flex items-stretch">
      <Button
        size={size}
        variant={variant}
        icon={main.icon}
        disabled={disabled || main.disabled}
        title={main.hint}
        onClick={main.onSelect}
        onContextMenu={more ? (e) => openMenu(e, title, items) : undefined}
      >
        {main.label}
      </Button>
      {more && (
        <Button size={size} variant={variant} className="-ml-px px-1.5" disabled={disabled} title={`More ways: ${items.slice(1).map((i) => i.label).join(', ')}`} onClick={(e) => openBelow(e, title, items)}>
          <ChevronDown className="h-3.5 w-3.5" />
        </Button>
      )}
    </span>
  )
}
