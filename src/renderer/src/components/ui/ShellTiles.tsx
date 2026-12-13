import { memo, useMemo } from 'react'
import { cn } from '../../lib/cn'
import type { ShellHandlers, ShellItem, ShellViewProps } from './shellTypes'
import { Pressable } from './Pressable'
import { VirtualGrid } from './VirtualGrid'
import { ShellAction, ShellSweep, asideOf, draggingIndices, enterStyle, itemInteractionProps, shellState, useShellAddTiles } from './ShellParts'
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
      title={item.title}
      style={enter ? enterStyle(index, props.style) : props.style}
      className={cn('shell-slate group flex w-full cursor-pointer flex-col text-left', enter && 'shell-enter')}
    >
      <ShellSweep />
      <span className="flex items-center justify-between gap-2 border-b border-line/40 px-2 py-1 font-label text-[9.5px] font-bold tracking-[0.16em]">
        <span className="truncate text-accent-soft">{item.tag ?? ''}</span>
        <span className="flex shrink-0 items-center gap-1.5">
          {aside && <span className="font-normal text-faint">{aside}</span>}
          {item.action && <ShellAction>{item.action}</ShellAction>}
        </span>
      </span>
      <span className="shell-art aspect-[4/3] w-full">{item.thumb ?? item.tile ?? <span className="flex h-full w-full items-center justify-center [&_svg]:h-[42%] [&_svg]:w-[42%]">{item.icon}</span>}</span>
      <span className="truncate px-2 pt-1.5 font-ui text-[11.5px] font-semibold caps-6 text-ink">
        <span className={picked ? 'shell-cursor' : undefined}>{item.title}</span>
      </span>
      <span className="flex min-h-5 items-center gap-2 px-2 pb-2 pt-0.5 font-label text-[10px] caps-8 text-faint">
        <span className="min-w-0 truncate">{item.subtitle ?? ''}</span>
      </span>
      {item.traits?.length ? (
        <span className="px-2 pb-2">
          <TraitChips traits={item.traits} />
        </span>
      ) : null}
    </Pressable>
  )
})

export function ShellTiles({ items, adds, scroller, handlers, pickedSet, draggingSet, overKey, transitionKey, shouldEnter, now, scale }: ShellViewProps) {
  const after = useShellAddTiles(adds)
  const keepMounted = useMemo(() => draggingIndices(items, draggingSet), [items, draggingSet])
  return (
    <VirtualGrid
      count={items.length}
      scroller={scroller}
      cellMin={150 * scale}
      gap={12}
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
