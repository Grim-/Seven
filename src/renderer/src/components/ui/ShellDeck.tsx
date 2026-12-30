import { memo, useMemo } from 'react'
import { cn } from '../../lib/cn'
import { pointerLight } from '../../lib/pointerLight'
import { PointerGlow } from './PointerGlow'
import type { ShellHandlers, ShellItem, ShellViewProps } from './shellTypes'
import { FaceCount, ShellAction, asideOf, draggingIndices, enterStyle, itemInteractionProps, shellState, useShellAddTiles } from './ShellParts'
import { ShellFace } from './ShellFace'
import { Pressable } from './Pressable'
import { VirtualGrid } from './VirtualGrid'

const DeckCell = memo(function DeckCell({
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
  return (
    <Pressable
      {...props}
      {...shellState(picked, over, dragging)}
      {...pointerLight}
      title={item.title}
      style={enter ? enterStyle(index, props.style) : props.style}
      className={cn('lit group block min-w-0 w-full cursor-pointer text-left', enter && 'shell-enter')}
    >
      {item.face ?? (
        <ShellFace
          title={item.title}
          label={item.tag}
          aside={asideOf(item, now)}
          color={item.color}
          art={item.thumb ?? item.tile}
          type={item.subtitle}
          body={item.excerpt}
        />
      )}
      <PointerGlow className="shell-cut rounded-[var(--radius-panel)]" />
      <FaceCount count={item.count} />
      {item.action && <ShellAction className="absolute right-2 top-2 z-10">{item.action}</ShellAction>}
    </Pressable>
  )
})

export function ShellDeck({ items, adds, scroller, handlers, pickedSet, draggingSet, overKey, transitionKey, shouldEnter, now, scale }: ShellViewProps) {
  const after = useShellAddTiles(adds)
  const keepMounted = useMemo(() => draggingIndices(items, draggingSet), [items, draggingSet])
  return (
    <VirtualGrid
      count={items.length}
      scroller={scroller}
      cellMin={200 * scale}
      gap={14}
      estimateRow={Math.round(280 * scale)}
      keyOf={(i) => items[i].key}
      keepMounted={keepMounted}
      after={after}
    >
      {(i) => {
        const item = items[i]
        return (
          <DeckCell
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
