import type { KeyboardEvent } from 'react'

export interface ListKeyOptions {
  /** Number of columns for 2D grid navigation (enables ArrowLeft/ArrowRight and row stepping). */
  cols?: number
  /** Step size for PageUp/PageDown (defaults to cols * 5 or 10). */
  pageSize?: number
  /** Wrap around ends when stepping by 1 (default true for 1D lists, false for 2D grids). */
  wrap?: boolean
  /** Optional callback receiving the newly focused index (e.g. for scrollToIndex). */
  onIndex?: (index: number) => void
}

export function listKeys<T>(
  list: T[],
  active: T | null,
  onMove: (item: T) => void,
  onEnter?: (item: T) => void,
  options?: ListKeyOptions
): (e: KeyboardEvent) => void {
  const cols = Math.max(1, options?.cols ?? 1)
  const pageSize = options?.pageSize ?? (cols > 1 ? cols * 4 : 10)
  const wrap = options?.wrap ?? cols === 1

  const jumpTo = (target: number) => {
    if (!list.length) return
    const clamped = wrap ? ((target % list.length) + list.length) % list.length : Math.max(0, Math.min(list.length - 1, target))
    options?.onIndex?.(clamped)
    onMove(list[clamped])
  }

  const step = (by: number) => {
    if (!list.length) return
    const at = active ? list.indexOf(active) : -1
    if (at < 0) return jumpTo(by > 0 ? 0 : list.length - 1)
    jumpTo(at + by)
  }

  const keys: Partial<Record<string, () => void>> = {
    ArrowDown: () => step(cols),
    ArrowUp: () => step(-cols),
    Home: () => jumpTo(0),
    End: () => jumpTo(list.length - 1),
    PageDown: () => step(pageSize),
    PageUp: () => step(-pageSize),
    Enter: () => active && onEnter?.(active),
    ...(cols > 1
      ? {
          ArrowRight: () => step(1),
          ArrowLeft: () => step(-1)
        }
      : {})
  }

  return (e) => {
    const run = keys[e.key]
    if (!run) return
    e.preventDefault()
    run()
  }
}
