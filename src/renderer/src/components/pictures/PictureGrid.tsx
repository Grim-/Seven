import { memo, useMemo, useRef, type MouseEvent, type ReactNode, type RefObject } from 'react'
import { useAsset } from '../../store/data'
import { AssetMedia } from './AssetMedia'
import { cn } from '../../lib/cn'
import type { ReorderProps } from '../ui/reorder'
import { VirtualGrid } from '../ui/VirtualGrid'
import { useScrollParent } from '../ui/VirtualList'

export interface PictureGridProps {
  ids: string[]
  min?: string
  wide?: boolean
  names?: boolean
  scroller?: RefObject<HTMLElement | null>
  isOn?: (id: string) => boolean
  onPick: (id: string, index: number) => void
  onMenu?: (e: MouseEvent, id: string, index: number) => void
  reorder?: { props: (index: number) => ReorderProps; isOver: (index: number) => boolean; dragging: number | null }
  className?: string
  children?: ReactNode
}

function parseMinPx(min: string): number {
  const n = parseFloat(min)
  if (!Number.isFinite(n) || n <= 0) return 128
  if (min.trim().endsWith('rem')) return Math.round(n * 16)
  return Math.round(n)
}

const PictureTile = memo(function PictureTile({
  id,
  index,
  wide,
  names,
  active,
  dragging,
  reorderProps,
  onPick,
  onMenu
}: {
  id: string
  index: number
  wide: boolean
  names: boolean
  active: boolean
  dragging: boolean
  reorderProps?: ReorderProps
  onPick: (id: string, index: number) => void
  onMenu?: (e: MouseEvent, id: string, index: number) => void
}) {
  const asset = useAsset(id)
  return (
    <button
      type="button"
      {...reorderProps}
      data-on={active ? 'true' : undefined}
      title={asset?.name ?? 'A file that no longer exists'}
      onClick={() => onPick(id, index)}
      onContextMenu={onMenu ? (e) => onMenu(e, id, index) : undefined}
      className={cn(
        'group relative block w-full overflow-hidden border bg-panel transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent',
        wide ? 'aspect-[4/3]' : 'aspect-square',
        active ? 'border-accent' : 'border-line/50 hover:border-accent/70',
        dragging && 'opacity-40'
      )}
    >
      <AssetMedia id={id} thumb={320} className="h-full w-full transition-transform group-hover:scale-105" />
      {names && asset && (
        <span className="absolute inset-x-0 bottom-0 truncate tone-panel-70 px-1.5 py-0.5 text-left font-ui text-[10px] text-ink/85">
          {asset.name}
        </span>
      )}
    </button>
  )
})

export function PictureGrid({ ids, min = '8rem', wide = false, names = false, scroller, isOn, onPick, onMenu, reorder, className, children }: PictureGridProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const resolvedScroller = useScrollParent(hostRef, scroller)
  const minPx = useMemo(() => parseMinPx(min), [min])
  const estimateRow = wide ? Math.round(minPx * 0.75) : minPx
  const keepMounted = useMemo(
    () => (reorder?.dragging != null ? [reorder.dragging] : undefined),
    [reorder?.dragging]
  )
  const after = useMemo(() => (children ? [children] : undefined), [children])

  return (
    <div ref={hostRef} className={cn('w-full min-w-0', className)}>
      <VirtualGrid
        count={ids.length}
        scroller={resolvedScroller}
        cellMin={minPx}
        gap={8}
        estimateRow={estimateRow}
        keyOf={(i) => ids[i]}
        keepMounted={keepMounted}
        after={after}
      >
        {(i) => {
          const id = ids[i]
          return (
            <PictureTile
              id={id}
              index={i}
              wide={wide}
              names={names}
              active={Boolean(isOn?.(id) || reorder?.isOver(i))}
              dragging={reorder?.dragging === i}
              reorderProps={reorder?.props(i)}
              onPick={onPick}
              onMenu={onMenu}
            />
          )
        }}
      </VirtualGrid>
    </div>
  )
}
