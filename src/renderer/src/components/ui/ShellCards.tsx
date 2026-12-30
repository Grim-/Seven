import { memo, useMemo } from 'react'
import { cn } from '../../lib/cn'
import { pointerLight } from '../../lib/pointerLight'
import { PointerGlow } from './PointerGlow'
import type { ShellHandlers, ShellItem, ShellViewProps } from './shellTypes'
import { Pressable } from './Pressable'
import { VirtualGrid } from './VirtualGrid'
import { ShellAction, ShellIcon, ShellSweep, asideOf, draggingIndices, enterStyle, itemInteractionProps, shellState } from './ShellParts'
import { TraitChips } from './TraitChips'

const CardCell = memo(function CardCell({
  item,
  index,
  picked,
  dragging,
  over,
  isTransition,
  enter,
  now,
  scale,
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
  scale: number
  handlers: ShellHandlers
}) {
  const props = itemInteractionProps(item, handlers, isTransition)
  const aside = asideOf(item, now)
  return (
    <Pressable
      {...props}
      {...shellState(picked, over, dragging)}
      {...pointerLight}
      style={enter ? enterStyle(index, props.style) : props.style}
      className={cn('shell-slate lit group flex w-full cursor-pointer gap-3 p-2.5 text-left', enter && 'shell-enter')}
    >
      <PointerGlow />
      <ShellSweep />
      {item.thumb ? (
        <span className="shell-art shrink-0" style={{ width: `${4 * scale}rem`, height: `${4 * scale}rem` }}>
          {item.thumb}
        </span>
      ) : (
        <span className="shell-art flex shrink-0 items-center justify-center" style={{ width: `${2.5 * scale}rem`, height: `${2.5 * scale}rem` }}>
          <ShellIcon scale={scale * 1.25}>{item.icon}</ShellIcon>
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex min-w-0 items-center gap-2">
          {item.tag && <span className="shell-tag">{item.tag}</span>}
          <span className={`min-w-0 flex-1 truncate font-ui text-[12.5px] font-semibold caps-5 text-ink ${picked ? 'shell-cursor' : ''}`}>{item.title}</span>
          {aside && <span className="shrink-0 font-ui text-[10px] text-faint">{aside}</span>}
          {item.action && <ShellAction className="shrink-0">{item.action}</ShellAction>}
        </span>
        {item.subtitle && <span className="truncate font-label text-[10.5px] caps-8 text-accent-soft">{item.subtitle}</span>}
        <TraitChips traits={item.traits} />
        {item.excerpt && <span className="line-clamp-3 text-[12px] leading-snug text-dim">{item.excerpt}</span>}
      </span>
    </Pressable>
  )
})

export function ShellCards({ items, adds, scroller, handlers, pickedSet, draggingSet, overKey, transitionKey, shouldEnter, now, scale }: ShellViewProps) {
  const after = useMemo(
    () =>
      adds.map((a) => (
        <button key={a.label} onClick={a.onClick} className="shell-add flex min-h-16 w-full items-center justify-center gap-2 font-label text-[11px] caps-10 [&_svg]:h-4 [&_svg]:w-4">
          {a.icon}
          {a.label}
        </button>
      )),
    [adds]
  )
  const keepMounted = useMemo(() => draggingIndices(items, draggingSet), [items, draggingSet])
  return (
    <VirtualGrid
      count={items.length}
      scroller={scroller}
      cellMin={17 * 16 * scale}
      gap={10}
      estimateRow={Math.round(92 * scale)}
      keyOf={(i) => items[i].key}
      keepMounted={keepMounted}
      after={after}
    >
      {(i) => {
        const item = items[i]
        return (
          <CardCell
            item={item}
            index={i}
            picked={pickedSet.has(item.key)}
            dragging={draggingSet.has(item.key)}
            over={overKey === item.key}
            isTransition={transitionKey === item.key}
            enter={shouldEnter(item.key)}
            now={now}
            scale={scale}
            handlers={handlers}
          />
        )
      }}
    </VirtualGrid>
  )
}
