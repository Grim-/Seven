import { useState, type MouseEvent, type ReactNode } from 'react'
import type { GraphProperty } from '@shared/graphTypes'
import { cn } from '../../lib/cn'
import { PropertyList } from './PropertyList'
import { StudioPreview } from './StudioPreview'
import { TagChips } from './TagChips'

/** A card to start something new from: a large preview (or icon), its name, description, exposed properties and tags. */
export function StudioRecipeCard({
  name,
  description,
  badge,
  icon,
  thumb,
  tags = [],
  properties,
  nameOf,
  disabled,
  onPick,
  onMenu,
  onTag
}: {
  name: string
  description?: string
  badge?: string
  icon?: ReactNode
  thumb?: (live: boolean) => ReactNode
  tags?: readonly string[]
  properties?: readonly GraphProperty[]
  nameOf?: (id: string) => string | undefined
  disabled?: boolean
  onPick: () => void
  onMenu?: (e: MouseEvent) => void
  onTag?: (tag: string) => void
}) {
  const [hovered, setHovered] = useState(false)
  return (
    <div
      role="button"
      tabIndex={0}
      aria-disabled={disabled}
      onClick={() => !disabled && onPick()}
      onKeyDown={(e) => {
        if (disabled || (e.key !== 'Enter' && e.key !== ' ')) return
        e.preventDefault()
        onPick()
      }}
      onContextMenu={onMenu}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn(
        'group flex flex-col overflow-hidden border border-line/55 tone-panel-80 text-left transition-colors hover:border-accent/70 focus-visible:border-accent cursor-pointer',
        disabled && 'pointer-events-none opacity-60'
      )}
    >
      <StudioPreview thumb={thumb} icon={icon} live={hovered} badge={badge} />
      <div className="flex flex-1 flex-col gap-1.5 px-3 py-2.5">
        <span className="truncate font-display text-[13px] font-bold text-ink group-hover:text-accent">{name}</span>
        {description && <p className="line-clamp-2 text-[11px] leading-snug text-dim">{description}</p>}
        <PropertyList properties={properties} nameOf={nameOf} />
        <TagChips tags={tags} onPick={onTag} limit={4} className="mt-auto" />
      </div>
    </div>
  )
}
