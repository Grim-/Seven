import { memo, useMemo } from 'react'
import { cn } from '../../lib/cn'
import { pointerLight } from '../../lib/pointerLight'
import type { ShellHandlers, ShellItem, ShellViewProps } from './shellTypes'
import { PictureStandIn } from './PictureStandIn'
import { Pressable } from './Pressable'
import { VirtualGrid } from './VirtualGrid'
import { ShellAction, asideOf, draggingIndices, enterStyle, itemInteractionProps, shellState, useShellAddTiles } from './ShellParts'
import { TraitChips } from './TraitChips'

const TileCell = memo(function TileCell({
  item,
  index,
  picked,
  dragging,
  over,
  isTransition,
  enter,
  now,
  handlers
}: {
  item: ShellItem
  index: number
  picked: boolean
  dragging: boolean
  over: boolean
  isTransition: boolean
  enter: boolean
  now: number
  handlers: ShellHandlers
}) {
  const props = itemInteractionProps(item, handlers, isTransition)
  const aside = asideOf(item, now)
  return (
    <Pressable
      {...props}
      {...shellState(picked, over, dragging)}
      {...pointerLight}
      title={item.title}
      style={enter ? enterStyle(index, props.style) : props.style}
      className={cn('light group relative block aspect-[5/6] w-full cursor-pointer border text-left outline-none', picked || over ? 'border-accent' : 'border-line/40', enter && 'shell-enter')}
    >
      <span className="absolute inset-0 overflow-hidden tone-well-60 text-accent-soft [&_img]:object-[50%_20%] [&_img]:transition-transform [&_img]:duration-300 group-hover:[&_img]:scale-[1.04]">
        {item.thumb ?? (item.tile ? <span className="flex h-full w-full items-center justify-center pb-6">{item.tile}</span> : <PictureStandIn icon={item.icon} text={item.excerpt} />)}
      </span>
      {item.tag && item.tag !== item.subtitle && (
        <span className="absolute left-1.5 top-1.5 z-[3] max-w-[60%] truncate tone-panel-85 px-1 py-0.5 font-label text-[9px] font-semibold text-dim">{item.tag}</span>
      )}
      {item.action && (
        <span className="absolute right-1.5 top-1.5 z-[3]">
          <ShellAction>{item.action}</ShellAction>
        </span>
      )}
      <span className="absolute inset-x-0 bottom-0 z-[3] flex flex-col gap-0.5 bg-gradient-to-t from-bg via-bg/80 to-transparent px-2.5 pb-2 pt-8">
        <span className="truncate font-ui text-[12px] font-semibold text-ink">{item.title}</span>
        {(item.subtitle || aside) && (
          <span className="flex min-w-0 items-center gap-2 font-ui text-[10.5px] text-dim">
            <span className="min-w-0 flex-1 truncate">{item.subtitle}</span>
            {aside && <span className="shrink-0 text-faint">{aside}</span>}
          </span>
        )}
        <TraitChips traits={item.traits} />
      </span>
    </Pressable>
  )
})

/** Each thing as its picture, edge to edge, with its name over it and light that follows the pointer. */
export function ShellTiles({ items, adds, scroller, handlers, pickedSet, draggingSet, overKey, transitionKey, shouldEnter, now, scale }: ShellViewProps) {
  const after = useShellAddTiles(adds)
  const keepMounted = useMemo(() => draggingIndices(items, draggingSet), [items, draggingSet])
  return (
    <VirtualGrid
      count={items.length}
      scroller={scroller}
      cellMin={150 * scale}
      gap={10}
      estimateRow={Math.round(190 * scale)}
      keyOf={(i) => items[i].key}
      keepMounted={keepMounted}
      after={after}
    >
      {(i) => {
        const item = items[i]
        return (
          <TileCell
            item={item}
            index={i}
            picked={pickedSet.has(item.key)}
            dragging={draggingSet.has(item.key)}
            over={overKey === item.key}
            isTransition={transitionKey === item.key}
            enter={shouldEnter(item.key)}
            now={now}
            handlers={handlers}
          />
        )
      }}
    </VirtualGrid>
  )
}
