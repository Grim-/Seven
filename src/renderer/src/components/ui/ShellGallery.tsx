import { memo, useMemo } from 'react'
import { cn } from '../../lib/cn'
import { pointerLight } from '../../lib/pointerLight'
import type { ShellHandlers, ShellItem, ShellViewProps } from './shellTypes'
import { Pressable } from './Pressable'
import { VirtualGrid } from './VirtualGrid'
import { ShellAction, draggingIndices, enterStyle, itemInteractionProps, shellState, useShellAddTiles } from './ShellParts'

const GalleryCell = memo(function GalleryCell({
  item,
  index,
  picked,
  dragging,
  over,
  isTransition,
  enter,
  handlers
}: {
  item: ShellItem
  index: number
  picked: boolean
  dragging: boolean
  over: boolean
  isTransition: boolean
  enter: boolean
  handlers: ShellHandlers
}) {
  const props = itemInteractionProps(item, handlers, isTransition)
  return (
    <Pressable
      {...props}
      {...shellState(picked, over, dragging)}
      title={item.title}
      style={enter ? enterStyle(index, props.style) : props.style}
      className={cn('shell-holo group relative w-full cursor-pointer px-2.5 pb-2.5 pt-3 text-left', enter && 'shell-enter')}
    >
      <span className="shell-corner left-0 top-0 border-l border-t" />
      <span className="shell-corner bottom-0 right-0 border-b border-r" />
      {item.action && <ShellAction className="absolute right-2 top-2 z-10">{item.action}</ShellAction>}
      {item.thumb ? (
        <span {...pointerLight} data-on={picked} className="light shell-clip relative block aspect-[4/3] w-full overflow-hidden">
          {item.thumb}
          {(item.tag || item.subtitle) && (
            <span className="pointer-events-none absolute bottom-1 left-1.5 max-w-[calc(100%-0.75rem)] truncate border border-secondary-ink/40 tone-panel-85 px-1 py-0.5 font-label text-[9px] font-semibold tracking-[0.12em] text-secondary-ink opacity-0 transition-opacity group-hover:opacity-100">
              {[item.tag, item.subtitle].filter(Boolean).join(' // ')}
            </span>
          )}
        </span>
      ) : (
        <span className="shell-holo-glyph flex aspect-[4/3] w-full items-center justify-center">
          {item.tile ?? <span className="flex h-full w-full items-center justify-center [&_svg]:h-[42%] [&_svg]:w-[42%]">{item.icon}</span>}
        </span>
      )}
      <span className="shell-holo-name mt-2 truncate font-ui text-[11.5px] font-semibold caps-8 text-ink">
        <span className={picked ? 'shell-cursor' : undefined}>{item.title}</span>
      </span>
      {!item.thumb && item.subtitle && <span className="mt-0.5 truncate font-label text-[10px] caps-12 text-faint">{item.subtitle}</span>}
    </Pressable>
  )
})

export function ShellGallery({ items, adds, scroller, handlers, pickedSet, draggingSet, overKey, transitionKey, shouldEnter, scale }: ShellViewProps) {
  const after = useShellAddTiles(adds)
  const keepMounted = useMemo(() => draggingIndices(items, draggingSet), [items, draggingSet])
  return (
    <VirtualGrid
      count={items.length}
      scroller={scroller}
      cellMin={180 * scale}
      gap={16}
      estimateRow={Math.round(210 * scale)}
      keyOf={(i) => items[i].key}
      keepMounted={keepMounted}
      after={after}
      className="shell-dots p-1"
    >
      {(i) => {
        const item = items[i]
        return (
          <GalleryCell
            item={item}
            index={i}
            picked={pickedSet.has(item.key)}
            dragging={draggingSet.has(item.key)}
            over={overKey === item.key}
            isTransition={transitionKey === item.key}
            enter={shouldEnter(item.key)}
            handlers={handlers}
          />
        )
      }}
    </VirtualGrid>
  )
}
