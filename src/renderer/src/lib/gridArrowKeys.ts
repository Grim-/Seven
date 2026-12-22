import type { KeyboardEvent } from 'react'

const STEP: Readonly<Record<string, (cols: number) => number>> = {
  ArrowLeft: () => -1,
  ArrowRight: () => 1,
  ArrowUp: (cols) => -cols,
  ArrowDown: (cols) => cols
}

/**
 * Arrow keys move focus between a CSS grid's cells (children marked `data-grid-cell`), rows counted from
 * the grid's live column count. Put it on the grid's `onKeyDown`; returns true when it moved.
 */
export function moveGridFocus(e: KeyboardEvent<HTMLElement>): boolean {
  const step = STEP[e.key]
  if (!step || e.altKey || e.ctrlKey || e.metaKey) return false
  const grid = e.currentTarget
  const cells = [...grid.querySelectorAll<HTMLElement>(':scope > [data-grid-cell]')]
  const at = cells.findIndex((c) => c === document.activeElement)
  if (at < 0) return false
  const cols = Math.max(1, getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length)
  const next = cells[at + step(cols)]
  if (!next) return false
  e.preventDefault()
  next.focus()
  return true
}
