import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { defaultRangeExtractor, useVirtualizer, type Range } from '@tanstack/react-virtual'
import { cn } from '../../lib/cn'

export interface VirtualListHandle {
  scrollToIndex: (index: number, options?: { align?: 'start' | 'center' | 'end' | 'auto'; behavior?: 'auto' | 'smooth' }) => void
  measure: () => void
}

export interface VirtualListProps {
  count: number
  scroller: RefObject<HTMLElement | null>
  estimate: number
  keyOf?: (index: number) => string | number
  overscan?: number
  gap?: number
  measure?: boolean
  keepMounted?: number[]
  className?: string
  rowClassName?: (index: number) => string | undefined
  children: (index: number) => ReactNode
}

function offsetIn(el: HTMLElement | null, scroller: HTMLElement | null): number {
  if (!el || !scroller) return 0
  return el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
}

/**
 * Resolve an explicit scroller ref, or walk up from `hostRef` to find the nearest
 * vertically scrollable container (including `hostRef` itself).
 */
export function useScrollParent(
  hostRef: RefObject<HTMLElement | null>,
  explicit?: RefObject<HTMLElement | null>
): RefObject<HTMLElement | null> {
  const autoRef = useRef<HTMLElement | null>(null)
  const [, bump] = useState(0)

  useLayoutEffect(() => {
    if (explicit) return
    let cur: HTMLElement | null = hostRef.current
    while (cur) {
      const oy = getComputedStyle(cur).overflowY
      if (oy === 'auto' || oy === 'scroll') {
        if (autoRef.current !== cur) {
          autoRef.current = cur
          bump((n) => n + 1)
        }
        return
      }
      cur = cur.parentElement
    }
  }, [hostRef, explicit])

  return explicit ?? autoRef
}

export const VirtualList = forwardRef<VirtualListHandle, VirtualListProps>(function VirtualList(
  { count, scroller, estimate, keyOf, overscan = 8, gap = 0, measure = true, keepMounted, className, rowClassName, children },
  ref
) {
  const list = useRef<HTMLDivElement>(null)
  const keyOfRef = useRef(keyOf)
  keyOfRef.current = keyOf
  const [scrollMargin, setScrollMargin] = useState(0)
  const [scrollEl, setScrollEl] = useState<HTMLElement | null>(null)

  const getItemKey = useMemo(() => (i: number) => keyOfRef.current ? keyOfRef.current(i) : i, [])

  const keepSet = useMemo(() => {
    if (!keepMounted?.length) return null
    const valid = keepMounted.filter((i) => i >= 0 && i < count)
    return valid.length ? valid : null
  }, [keepMounted, count])

  const rangeExtractor = useMemo(() => {
    if (!keepSet) return defaultRangeExtractor
    return (range: Range) => {
      const base = defaultRangeExtractor(range)
      const merged = new Set(base)
      for (const idx of keepSet) {
        if (idx >= 0 && idx < range.count) merged.add(idx)
      }
      return [...merged].sort((a, b) => a - b)
    }
  }, [keepSet])

  const virtualizer = useVirtualizer({
    count,
    getScrollElement: () => scroller.current,
    estimateSize: () => estimate,
    getItemKey,
    overscan,
    gap,
    scrollMargin,
    rangeExtractor
  })
  useImperativeHandle(
    ref,
    () => ({
      scrollToIndex: (index, options) => {
        if (index < 0 || index >= count) return
        virtualizer.scrollToIndex(index, options)
      },
      measure: () => virtualizer.measure()
    }),
    [virtualizer, count]
  )

  const syncMargin = useCallback(() => {
    const el = list.current
    const sc = scroller.current
    if (!el || !sc) return
    const next = Math.round(offsetIn(el, sc))
    setScrollMargin((prev) => (prev === next ? prev : next))
  }, [scroller])

  // Content above the list (an empty state, banners) can come and go without the scroller resizing,
  // so the list's offset is re-read after every render, not only on scroller resize.
  useLayoutEffect(syncMargin)

  useLayoutEffect(() => {
    const sc = scroller.current
    if (!sc) return
    const ro = new ResizeObserver(syncMargin)
    ro.observe(sc)
    return () => ro.disconnect()
  }, [scroller, scrollEl, syncMargin])

  // The scroller's ref attaches after this list's first layout pass; re-render once it exists so
  // the virtualizer and the observers above pick it up.
  useEffect(() => {
    if (scroller.current !== scrollEl) setScrollEl(scroller.current)
  })

  const items = virtualizer.getVirtualItems()
  const margin = virtualizer.options.scrollMargin

  return (
    <div ref={list} className={cn('relative w-full shrink-0', className)} style={{ height: virtualizer.getTotalSize() }}>
      {items.map((v) => (
        <div
          key={v.key}
          data-index={v.index}
          ref={measure ? virtualizer.measureElement : undefined}
          className={cn('absolute left-0 top-0 w-full', rowClassName?.(v.index))}
          style={{ transform: `translateY(${v.start - margin}px)` }}
        >
          {children(v.index)}
        </div>
      ))}
    </div>
  )
})
