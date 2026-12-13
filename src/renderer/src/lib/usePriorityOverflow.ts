import { useLayoutEffect, useMemo, useState, type RefObject } from 'react'

export interface PriorityItem {
  id: string
  priority?: number
}

export interface PriorityOverflowOptions {
  /** Item id that should receive top priority (e.g. currently active tab) so it stays visible whenever space allows. */
  boostId?: string | null
  /** Always reserve space for the overflow/menu trigger even when nothing overflows (e.g. touch Menu tab). */
  alwaysReserveTrigger?: boolean
  /** Extra dependencies that affect item widths (e.g. compact layout toggle). */
  measureKey?: string | number | boolean
}

export function computePriorityOverflow<T extends PriorityItem>(
  items: readonly T[],
  widths: readonly number[],
  containerWidth: number,
  triggerWidth: number,
  boostId?: string | null,
  alwaysReserveTrigger = false
): { visibleIds: Set<string> } {
  const totalWidth = widths.reduce((sum, w) => sum + w, 0)
  const fullBudget = alwaysReserveTrigger ? Math.max(0, containerWidth - triggerWidth) : containerWidth
  if (totalWidth <= fullBudget) {
    return { visibleIds: new Set(items.map((item) => item.id)) }
  }

  const budget = Math.max(0, containerWidth - triggerWidth)
  const ranked = items
    .map((item, index) => ({
      id: item.id,
      index,
      width: widths[index] ?? 0,
      priority: item.id === boostId ? Number.POSITIVE_INFINITY : (item.priority ?? 50)
    }))
    .sort((a, b) => b.priority - a.priority || a.index - b.index)

  const visibleIds = new Set<string>()
  let used = 0
  for (const entry of ranked) {
    if (used + entry.width <= budget) {
      visibleIds.add(entry.id)
      used += entry.width
    }
  }
  return { visibleIds }
}

/**
 * Measures items from an off-flow hidden strip against `containerRef.clientWidth`
 * and partitions them into `visible` and `overflow` (both preserving original declaration order)
 * by dropping lowest-priority items first.
 */
export function usePriorityOverflow<T extends PriorityItem>(
  items: readonly T[],
  containerRef: RefObject<HTMLElement | null>,
  measureRefs: RefObject<(HTMLElement | null)[]>,
  triggerRef: RefObject<HTMLElement | null>,
  options?: PriorityOverflowOptions
): { visible: T[]; overflow: T[] } {
  const boostId = options?.boostId ?? null
  const alwaysReserveTrigger = options?.alwaysReserveTrigger ?? false
  const measureKey = options?.measureKey
  const [visibleKey, setVisibleKey] = useState<string>(() => items.map((i) => i.id).join('\n'))

  useLayoutEffect(() => {
    const slot = containerRef.current
    if (!slot) return
    const recalc = () => {
      const containerWidth = slot.clientWidth
      const triggerWidth = triggerRef.current?.offsetWidth ?? 0
      const widths = items.map((_, i) => measureRefs.current?.[i]?.offsetWidth ?? 0)
      const { visibleIds } = computePriorityOverflow(items, widths, containerWidth, triggerWidth, boostId, alwaysReserveTrigger)
      const nextKey = items
        .filter((i) => visibleIds.has(i.id))
        .map((i) => i.id)
        .join('\n')
      setVisibleKey((prev) => (prev === nextKey ? prev : nextKey))
    }
    recalc()
    const observer = new ResizeObserver(recalc)
    observer.observe(slot)
    return () => observer.disconnect()
  }, [items, containerRef, measureRefs, triggerRef, boostId, alwaysReserveTrigger, measureKey])

  return useMemo(() => {
    const set = new Set(visibleKey ? visibleKey.split('\n') : [])
    const visible: T[] = []
    const overflow: T[] = []
    for (const item of items) {
      if (set.has(item.id)) visible.push(item)
      else overflow.push(item)
    }
    return { visible, overflow }
  }, [items, visibleKey])
}
