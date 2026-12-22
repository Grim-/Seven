import { cleanCollisionBox, type CollisionBox } from '../maps'
import type { Bounds, Point, Size } from '../shapes'

const FULL: CollisionBox = { x: 0, y: 0, w: 1, h: 1 }

/** An object's footprint in its picture's pixels (the whole picture when it has none). */
export function footprintRect(box: CollisionBox | undefined, size: Size): Bounds {
  const b = box ?? FULL
  return { x: b.x * size.w, y: b.y * size.h, w: b.w * size.w, h: b.h * size.h }
}

/** A pixel rectangle back as a footprint, clipped to the picture; undefined when it covers all of it. */
export function footprintBox(rect: Bounds, size: Size): CollisionBox | undefined {
  const x = Math.min(rect.x, rect.x + rect.w)
  const y = Math.min(rect.y, rect.y + rect.h)
  return cleanCollisionBox({ x: x / size.w, y: y / size.h, w: Math.abs(rect.w) / size.w, h: Math.abs(rect.h) / size.h })
}

/** An interaction point's spot on the picture: points are stored as offsets from its centre. */
export const pointOnPicture = (offset: Point, size: Size): Point => ({ x: size.w / 2 + offset.x, y: size.h / 2 + offset.y })

/** A spot on the picture as an interaction point's offset from the centre, in whole pixels. */
export const offsetFromCentre = (at: Point, size: Size): Point => ({ x: Math.round(at.x - size.w / 2), y: Math.round(at.y - size.h / 2) })
