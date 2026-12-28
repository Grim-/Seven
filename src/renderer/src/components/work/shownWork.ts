import { useEffect, useMemo, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { WORK_SHOWN_AFTER_MS, workStays, type WorkItem } from '@shared/work'
import { allWork, useWork } from '../../store/work'

/** How long a piece of work ran (ms): to its end, or to `now` while it runs. */
export const workRan = (item: WorkItem, now: number): number => (item.ended ?? now) - item.started

/** Whether a piece of work has run long enough to show, as of `now`; what stays until dismissed always shows. */
const shownAt = (item: WorkItem, now: number) => workStays(item) || workRan(item, now) >= WORK_SHOWN_AFTER_MS

/**
 * The work to show now, the engine's and the window's, oldest first (only what `pick` keeps, when given): work that ran
 * past `WORK_SHOWN_AFTER_MS`. It looks again only when a piece of work reaches that, never on a timer.
 */
export function useShownWork(pick?: (item: WorkItem) => boolean): WorkItem[] {
  const items = useWork(useShallow((s) => allWork(s).filter((item) => !pick || pick(item))))
  const [now, setNow] = useState(() => Date.now())
  const waiting = items.filter((item) => item.state === 'running' && !shownAt(item, now))
  const next = waiting.length ? Math.min(...waiting.map((item) => item.started + WORK_SHOWN_AFTER_MS)) : null
  useEffect(() => {
    if (next === null) return
    const timer = setTimeout(() => setNow(Math.max(Date.now(), next)), Math.max(0, next - Date.now()))
    return () => clearTimeout(timer)
  }, [next])
  return useMemo(() => items.filter((item) => shownAt(item, now)), [items, now])
}

/** How far along running work is together (0–1), from the work that knows its total; null when none does. */
export function workProgress(items: readonly WorkItem[]): number | null {
  const counted = items.filter((item) => item.state === 'running' && item.total)
  if (!counted.length) return null
  const total = counted.reduce((sum, item) => sum + (item.total ?? 0), 0)
  return counted.reduce((sum, item) => sum + Math.min(item.done, item.total ?? 0), 0) / total
}

/** A count as a person reads it: whole, or to a tenth (megabytes). */
const countText = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(1))

/** How much of a piece of work is done, as a person reads it ("12 of 40 chunks", "3.5 of 80.2 MB"); empty when it doesn't count. */
export function workAmount(item: WorkItem): string {
  const unit = item.unit ? ` ${item.unit}` : ''
  if (item.total) return `${countText(item.done)} of ${countText(item.total)}${unit}`
  return item.done ? `${countText(item.done)}${unit}` : ''
}

/** A piece of work's share done (0–1), or null when it doesn't know its total. */
export const itemProgress = (item: WorkItem): number | null => (item.total ? Math.min(1, item.done / item.total) : null)

/** How fast running counted work goes (units a second, since it started, from what it had done then) and how long it has left; null until it has moved. */
export function workPace(item: WorkItem, now: number): { perSecond: number; secondsLeft: number | null } | null {
  const seconds = (now - item.started) / 1000
  const moved = item.done - item.startedDone
  if (item.state !== 'running' || seconds <= 0 || moved <= 0) return null
  const perSecond = moved / seconds
  return { perSecond, secondsLeft: item.total ? Math.max(0, (item.total - item.done) / perSecond) : null }
}
