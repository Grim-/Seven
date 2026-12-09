import type { PointerEvent as ReactPointerEvent } from 'react'

/** Where a floating slate sits and how big it is, in window pixels. */
export interface SlateFrame {
  x: number
  y: number
  w: number
  h: number
}

export type SlateFrameEdge = 'l' | 'r' | 'b' | 'bl' | 'br'

/** How close an edge has to come to another before it snaps to it. */
const SNAP = 12
/** How much of a slate always stays on screen, so its header can still be grabbed. */
const KEEP = 72
const HEADER = 36

/** Pulls a slate back far enough onto the window that its header can always be reached. */
export function onScreen<T extends SlateFrame>(frame: T): T {
  const vw = window.innerWidth
  const vh = window.innerHeight
  return {
    ...frame,
    x: Math.min(Math.max(frame.x, KEEP - frame.w), vw - KEEP),
    y: Math.min(Math.max(frame.y, 0), Math.max(0, vh - HEADER))
  }
}

function snapAxis(pos: number, size: number, lines: number[]): number {
  let best = pos
  let gap = SNAP + 1
  for (const line of lines) {
    const start = Math.abs(pos - line)
    if (start < gap) {
      gap = start
      best = line
    }
    const end = Math.abs(pos + size - line)
    if (end < gap) {
      gap = end
      best = line - size
    }
  }
  return best
}

/** Snaps a slate's edges to the window's edges and to the edges of the slates around it. */
export function snapFrame(frame: SlateFrame, others: DOMRect[] = []): { x: number; y: number } {
  const xs = [0, window.innerWidth, ...others.flatMap((r) => [r.left, r.right])]
  const ys = [0, window.innerHeight, ...others.flatMap((r) => [r.top, r.bottom])]
  return { x: snapAxis(frame.x, frame.w, xs), y: snapAxis(frame.y, frame.h, ys) }
}

function follow(onMove: (ev: PointerEvent) => void, onEnd?: () => void): void {
  const up = () => {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', up)
    onEnd?.()
  }
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', up)
}

/**
 * Moves a slate by its header: it snaps to the window and to the slates around it (hold Alt to
 * place it freely) and never leaves the screen.
 */
export function dragFrame(
  e: ReactPointerEvent,
  from: SlateFrame,
  onMove: (at: { x: number; y: number }, ev: PointerEvent) => void,
  opts: { others?: () => DOMRect[]; onEnd?: () => void } = {}
): void {
  if (e.button !== 0) return
  const start = { x: e.clientX, y: e.clientY }
  follow((ev) => {
    const loose = { ...from, x: from.x + (ev.clientX - start.x), y: from.y + (ev.clientY - start.y) }
    const snapped = ev.altKey ? loose : { ...loose, ...snapFrame(loose, opts.others?.() ?? []) }
    const at = onScreen(snapped)
    onMove({ x: at.x, y: at.y }, ev)
  }, opts.onEnd)
}

/** Resizes a slate from one of its edges, never smaller than its minimum. */
export function resizeFrame(
  e: ReactPointerEvent,
  edge: SlateFrameEdge,
  from: SlateFrame,
  onSize: (patch: Partial<SlateFrame>) => void,
  min: { w: number; h: number } = { w: 280, h: 180 }
): void {
  if (e.button !== 0) return
  e.stopPropagation()
  e.preventDefault()
  const start = { x: e.clientX, y: e.clientY }
  const left = edge === 'l' || edge === 'bl'
  const tall = edge !== 'l' && edge !== 'r'
  follow((ev) => {
    const dx = ev.clientX - start.x
    const dy = ev.clientY - start.y
    const patch: Partial<SlateFrame> = {}
    if (left) {
      const w = Math.max(min.w, from.w - dx)
      patch.w = w
      patch.x = from.x + (from.w - w)
    } else if (edge !== 'b') {
      patch.w = Math.max(min.w, from.w + dx)
    }
    if (tall) patch.h = Math.max(min.h, from.h + dy)
    onSize(patch)
  })
}
