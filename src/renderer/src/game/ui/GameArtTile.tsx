import type { ReactNode } from 'react'
import { AssetMedia } from '../../components/pictures/AssetMedia'
import { cn } from '../../lib/cn'
import { getGameVisual } from './gameVisuals'

export type GameArtSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'fill'

const SIZE_CLASS: Record<GameArtSize, { box: string; icon: string; mono: string }> = {
  xs: { box: 'h-7 w-7', icon: 'h-3.5 w-3.5', mono: 'text-[9px]' },
  sm: { box: 'h-9 w-9', icon: 'h-4 w-4', mono: 'text-[10px]' },
  md: { box: 'h-12 w-12', icon: 'h-5 w-5', mono: 'text-[11px]' },
  lg: { box: 'h-14 w-14', icon: 'h-5 w-5', mono: 'text-[12px]' },
  xl: { box: 'h-20 w-20', icon: 'h-7 w-7', mono: 'text-[15px]' },
  fill: { box: 'h-full w-full', icon: 'h-5 w-5', mono: 'text-[11px]' }
}

function monogramOf(name: string): string {
  const words = name.trim().split(/[\s_-]+/).filter(Boolean)
  if (!words.length) return '?'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase()
}

export interface GameArtTileProps {
  image?: string | null
  label: string
  category?: 'item' | 'ability' | 'buff' | 'trait' | 'class'
  damageType?: string
  size?: GameArtSize
  count?: number
  hotkey?: string | number
  badge?: string | null
  placeholder?: ReactNode
  selected?: boolean
  dim?: boolean
  className?: string
}

/**
 * Unified CRPG artwork tile used across Inventory, Equipment Paperdoll, Action Bar,
 * Spellbook, Character Buffs, ShopView, and BattleView.
 * Renders full-bleed artwork when assigned, or a refined stylized crest + monogram fallback.
 */
export function GameArtTile({
  image,
  label,
  category = 'item',
  damageType = '',
  size = 'lg',
  count,
  hotkey,
  badge,
  placeholder,
  selected = false,
  dim = false,
  className
}: GameArtTileProps) {
  const cleanImage = typeof image === 'string' ? image.trim() : ''
  const dims = SIZE_CLASS[size]
  const visualKind = category === 'ability' ? 'ability' : 'item'
  const visual = getGameVisual(label, damageType, visualKind)
  const FallbackIcon = visual.Icon

  return (
    <div
      className={cn(
        'relative flex shrink-0 select-none items-center justify-center overflow-hidden border tone-well-85 transition-all',
        dims.box,
        selected
          ? 'border-accent ring-1 ring-accent/70 shadow-[0_0_10px_color-mix(in_srgb,var(--color-accent)_calc(35%*var(--glow)),transparent)]'
          : cleanImage
            ? 'border-line/70 hover:border-accent/80'
            : cn(visual.border, 'hover:border-accent/80'),
        dim && 'opacity-45',
        className
      )}
    >
      {cleanImage ? (
        cleanImage.startsWith('data:') ? (
          <img src={cleanImage} alt={label} className="h-full w-full object-cover" draggable={false} />
        ) : (
          <AssetMedia id={cleanImage} className="h-full w-full object-cover" />
        )
      ) : placeholder ? (
        placeholder
      ) : (
        <div
          className={cn(
            'flex h-full w-full flex-col items-center justify-center gap-0.5 bg-gradient-to-b from-ink/[0.06] to-transparent',
            visual.bg
          )}
        >
          <FallbackIcon className={cn('opacity-90', dims.icon, visual.color)} />
          {size !== 'xs' && size !== 'sm' && (
            <span className={cn('max-w-[90%] truncate font-label font-bold tracking-wider opacity-75', dims.mono, visual.color)}>
              {monogramOf(label)}
            </span>
          )}
        </div>
      )}

      {/* Subtle inner bevel highlight */}
      <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-ink)_8%,transparent)]" />

      {hotkey !== undefined && hotkey !== '' && (
        <span className="pointer-events-none absolute left-0.5 top-0.5 border border-line/50 tone-panel-90 px-1 font-data text-[8px] font-bold leading-tight text-dim">
          {hotkey}
        </span>
      )}

      {badge && (
        <span className="pointer-events-none absolute bottom-0.5 left-0.5 border border-accent/40 tone-panel-90 px-1 font-label text-[7.5px] font-bold leading-tight caps text-accent">
          {badge}
        </span>
      )}

      {typeof count === 'number' && count > 1 && (
        <span className="pointer-events-none absolute bottom-0.5 right-0.5 border border-line/60 tone-panel-95 px-1 font-data text-[9px] font-bold leading-tight text-ink">
          {count}
        </span>
      )}
    </div>
  )
}
