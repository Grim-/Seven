import { useRef, type PointerEvent, type RefObject } from 'react'

/** Where a pointer is over `area`: `x` 0 at the left to 1 at the right, `y` 0 at the top to 1 at the bottom, kept inside it. */
export function pointIn(e: { clientX: number; clientY: number }, area: HTMLElement | null): { x: number; y: number } {
  if (!area) return { x: 0, y: 0 }
  const rect = area.getBoundingClientRect()
  const along = (v: number, start: number, size: number) => (size > 0 ? Math.min(1, Math.max(0, (v - start) / size)) : 0)
  return { x: along(e.clientX, rect.left, rect.width), y: along(e.clientY, rect.top, rect.height) }
}

/**
 * Dragging the stops of a bar or curve. Pressing stop `i` selects it and holds the pointer; while held,
 * `onMove` gets where the pointer is over `area` (`pointIn`).
 */
export function useStopDrag(area: RefObject<HTMLElement | null>, onSelect: (i: number) => void, onMove: (i: number, at: { x: number; y: number }) => void) {
  const dragging = useRef<number | null>(null)
  return {
    down: (i: number) => (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return
      onSelect(i)
      dragging.current = i
      e.currentTarget.setPointerCapture(e.pointerId)
    },
    move: (e: PointerEvent<HTMLElement>) => {
      if (dragging.current !== null) onMove(dragging.current, pointIn(e, area.current))
    },
    up: () => {
      dragging.current = null
    }
  }
}
