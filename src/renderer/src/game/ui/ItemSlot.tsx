import { useState, type MouseEvent, type ReactNode } from 'react'
import { hideTip, showTip } from '../../components/ui/TooltipHost'
import { cn } from '../../lib/cn'
import { ACTION_DRAG_MIME, setCompactDragGhost, type ActionDragPayload } from '../../components/play/hud/actionSlots'
import { GameArtTile, type GameArtSize } from './GameArtTile'

const MIME = 'application/x-seven-item'

export interface ItemDrag {
  uid: string
  from: string
}

export interface SlotItem {
  uid: string
  label: string
  count: number
  image?: string | null
}

const TILE_DIM: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-10 w-10',
  md: 'h-12 w-12',
  lg: 'h-14 w-14'
}

export function ItemSlot({
  item,
  from,
  label,
  icon,
  size = 'lg',
  compact,
  selected,
  dim,
  tip,
  onDropItem,
  onClick,
  onDoubleClick,
  onHover,
  onMenu,
  className
}: {
  item: SlotItem | null
  from: string
  label?: string
  icon?: ReactNode
  size?: 'sm' | 'md' | 'lg'
  compact?: boolean
  selected?: boolean
  dim?: boolean
  tip?: { title: string; body: ReactNode }
  onDropItem?: (drag: ItemDrag) => void
  onClick?: () => void
  onDoubleClick?: () => void
  onHover?: () => void
  onMenu?: (e: MouseEvent) => void
  className?: string
}) {
  const [over, setOver] = useState(false)

  const dragProps = {
    draggable: !!item,
    onDragStart: (e: React.DragEvent<HTMLDivElement>) => {
      if (!item) return
      hideTip('component')
      e.dataTransfer.setData(MIME, JSON.stringify({ uid: item.uid, from } satisfies ItemDrag))
      e.dataTransfer.setData(
        ACTION_DRAG_MIME,
        JSON.stringify({ kind: 'item', uid: item.uid, id: item.uid, label: item.label } satisfies ActionDragPayload)
      )
      e.dataTransfer.effectAllowed = 'move'
      setCompactDragGhost(e, item.label, 'var(--color-accent)')
    },
    onDragOver: (e: React.DragEvent<HTMLDivElement>) => {
      if (!onDropItem || !e.dataTransfer.types.includes(MIME)) return
      e.preventDefault()
      setOver(true)
    },
    onDragLeave: () => setOver(false),
    onDrop: (e: React.DragEvent<HTMLDivElement>) => {
      setOver(false)
      const raw = e.dataTransfer.getData(MIME)
      if (!raw || !onDropItem) return
      e.preventDefault()
      const drag = JSON.parse(raw) as ItemDrag
      if (drag.from !== from || drag.uid !== item?.uid) onDropItem(drag)
    },
    onMouseEnter: (e: React.MouseEvent<HTMLDivElement>) => {
      onHover?.()
      if (tip) showTip(e.currentTarget, tip.title, tip.body, 'top')
    },
    onMouseLeave: () => hideTip('component'),
    onClick,
    onDoubleClick,
    onContextMenu: onMenu
  }

  if (compact) {
    return (
      <div
        {...dragProps}
        className={cn(
          'group flex h-9 min-w-0 select-none items-center gap-2 border px-1.5 transition-colors',
          item
            ? 'cursor-grab border-line/50 tone-panel-50 hover:border-accent/70 active:cursor-grabbing'
            : 'border-line/30 tone-panel-25 hover:border-line/55',
          selected && 'border-accent bg-accent/10',
          over && 'border-accent bg-accent/15',
          dim && 'opacity-40',
          className
        )}
      >
        {item ? (
          <GameArtTile image={item.image} label={item.label} category="item" size="xs" />
        ) : (
          icon && (
            <span className="flex h-7 w-7 shrink-0 items-center justify-center border border-line/30 tone-well-40 text-faint/55 [&_svg]:h-3.5 [&_svg]:w-3.5">
              {icon}
            </span>
          )
        )}
        {label && (
          <span className="shrink-0 font-label text-[9.5px] caps-8 text-dim">{label}</span>
        )}
        <span className={cn('min-w-0 flex-1 truncate text-[12px]', item ? 'font-medium text-ink' : 'text-faint')}>
          {item ? item.label : 'Empty'}
        </span>
        {item && item.count > 1 && (
          <span className="shrink-0 font-data text-[10.5px] font-semibold tabular-nums text-accent">
            ×{item.count}
          </span>
        )}
      </div>
    )
  }

  const artSize: GameArtSize = size === 'sm' ? 'fill' : 'fill'

  return (
    <div
      {...dragProps}
      title={item ? item.label : label}
      className={cn(
        'group relative flex shrink-0 select-none items-center justify-center transition-all',
        TILE_DIM[size],
        item ? 'cursor-grab active:cursor-grabbing' : 'border border-line/40 tone-well-50 hover:border-line/70',
        over && 'ring-2 ring-accent',
        dim && 'opacity-40',
        className
      )}
    >
      {item ? (
        <GameArtTile
          image={item.image}
          label={item.label}
          category="item"
          size={artSize}
          count={item.count}
          selected={selected}
        />
      ) : (
        <>
          {icon && (
            <span className="pointer-events-none text-faint/35 transition-colors group-hover:text-faint/65 [&_svg]:h-4 [&_svg]:w-4">
              {icon}
            </span>
          )}
          {label && (
            <span className="pointer-events-none absolute bottom-0.5 inset-x-0.5 truncate text-center font-label text-[7.5px] caps text-faint/75">
              {label}
            </span>
          )}
        </>
      )}
    </div>
  )
}
