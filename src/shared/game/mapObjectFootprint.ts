import { cleanCollisionBox, objectCenter, type CollisionBox, type MapData, type ObjectLayerData } from '../maps'
import type { Bounds, Point, Size } from '../shapes'

const FULL: CollisionBox = { x: 0, y: 0, w: 1, h: 1 }

/** Calls `visit` with every map tile (column, row) a placed object's rotated footprint covers. */
export function footprintTiles(map: MapData, obj: ObjectLayerData, visit: (column: number, row: number) => void): void {
  const tileW = Math.max(1, map.tile.w)
  const tileH = Math.max(1, map.tile.h)
  const fullW = Math.max(1, obj.size.w * (obj.scale || 1))
  const fullH = Math.max(1, obj.size.h * (obj.scale || 1))
  const box = obj.collisionBox ?? FULL
  const w = Math.max(1, fullW * Math.max(0.02, Math.min(1, box.w)))
  const h = Math.max(1, fullH * Math.max(0.02, Math.min(1, box.h)))
  const spriteCenter = objectCenter(obj, map.layers)
  const localCx = (box.x + box.w / 2 - 0.5) * fullW * (obj.flip ? -1 : 1)
  const localCy = (box.y + box.h / 2 - 0.5) * fullH
  const angle = (obj.rotation * Math.PI) / 180
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const center = { x: spriteCenter.x + localCx * cos - localCy * sin, y: spriteCenter.y + localCx * sin + localCy * cos }
  const a = Math.abs(cos)
  const b = Math.abs(sin)
  const rx = (a * w + b * h) / 2
  const ry = (b * w + a * h) / 2
  const minC = Math.floor((center.x - rx) / tileW)
  const maxC = Math.ceil((center.x + rx) / tileW)
  const minR = Math.floor((center.y - ry) / tileH)
  const maxR = Math.ceil((center.y + ry) / tileH)
  for (let r = minR; r < maxR; r++) {
    for (let c = minC; c < maxC; c++) {
      const dx = (c + 0.5) * tileW - center.x
      const dy = (r + 0.5) * tileH - center.y
      if (2 * Math.abs(dx * cos + dy * sin) >= w + tileW * a + tileH * b) continue
      if (2 * Math.abs(dy * cos - dx * sin) >= h + tileW * b + tileH * a) continue
      visit(c, r)
    }
  }
}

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
