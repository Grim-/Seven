import type { CSSProperties } from 'react'
import type { Bounds, Point, Size } from '@shared/shapes'

/** Where a box sits in a parent spanning `size` of its units, whose top-left corner is at `origin`. */
export function boundsStyle(b: Bounds, size: Size, origin: Point = { x: 0, y: 0 }): CSSProperties {
  return { left: `${((b.x - origin.x) / size.w) * 100}%`, top: `${((b.y - origin.y) / size.h) * 100}%`, width: `${(b.w / size.w) * 100}%`, height: `${(b.h / size.h) * 100}%` }
}
