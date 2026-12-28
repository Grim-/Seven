import type { CSSProperties } from 'react'
import type { Bounds, Point } from '@shared/shapes'

/** Where an element covering `box` of what is shown sits, drawn from what is shown's 0,0 (its box may start left of or above it). */
export const boxPlace = (box: Bounds): CSSProperties => ({ left: box.x, top: box.y, width: box.w, height: box.h })

/** An svg covering `box`, drawn in what is shown's own pixels: spread onto an absolutely placed `<svg>`. */
export const boxSvg = (box: Bounds): { viewBox: string; style: CSSProperties } => ({ viewBox: `${box.x} ${box.y} ${box.w} ${box.h}`, style: boxPlace(box) })

/** The spot of what is shown under the pointer, read from `el`, an element covering `box` of it (at any zoom). */
export function spotOver(el: Element, box: Bounds, e: { clientX: number; clientY: number }): Point {
  const r = el.getBoundingClientRect()
  const across = r.width > 0 ? box.w / r.width : 1
  const down = r.height > 0 ? box.h / r.height : 1
  return { x: box.x + (e.clientX - r.left) * across, y: box.y + (e.clientY - r.top) * down }
}
