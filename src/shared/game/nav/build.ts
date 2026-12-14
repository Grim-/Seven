import { placedKey } from '../../effects'
import { isBeingMapObject, mapArea, mapObjects, objectCenter, resolveObjectState, type MapData, type ObjectLayerData } from '../../maps'
import type { Point } from '../../shapes'
import { NavGrid } from './grid'

function applyObjectFootprint(
  grid: NavGrid,
  map: MapData,
  obj: ObjectLayerData,
  blocked: boolean
): void {
  const tileW = Math.max(1, map.tile.w)
  const tileH = Math.max(1, map.tile.h)
  const fullW = Math.max(1, obj.size.w * (obj.scale || 1))
  const fullH = Math.max(1, obj.size.h * (obj.scale || 1))
  const box = obj.collisionBox ?? { x: 0, y: 0, w: 1, h: 1 }
  const w = Math.max(1, fullW * Math.max(0.02, Math.min(1, box.w)))
  const h = Math.max(1, fullH * Math.max(0.02, Math.min(1, box.h)))

  const spriteCenter = objectCenter(obj, map.layers)
  const localCx = (box.x + box.w / 2 - 0.5) * fullW
  const localCy = (box.y + box.h / 2 - 0.5) * fullH
  const angle = (obj.rotation * Math.PI) / 180
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const center = {
    x: spriteCenter.x + localCx * cos - localCy * sin,
    y: spriteCenter.y + localCx * sin + localCy * cos
  }

  const a = Math.abs(cos)
  const b = Math.abs(sin)
  const rx = (a * w + b * h) / 2
  const ry = (b * w + a * h) / 2
  const minC = Math.max(0, Math.floor((center.x - rx) / tileW))
  const maxC = Math.min(grid.cols, Math.ceil((center.x + rx) / tileW))
  const minR = Math.max(0, Math.floor((center.y - ry) / tileH))
  const maxR = Math.min(grid.rows, Math.ceil((center.y + ry) / tileH))

  for (let r = minR; r < maxR; r++) {
    for (let c = minC; c < maxC; c++) {
      const dx = (c + 0.5) * tileW - center.x
      const dy = (r + 0.5) * tileH - center.y
      if (2 * Math.abs(dx * cos + dy * sin) >= w + tileW * a + tileH * b) continue
      if (2 * Math.abs(dy * cos - dx * sin) >= h + tileW * b + tileH * a) continue
      grid.block(c, r, blocked)
    }
  }
}

/**
 * Builds a navigation grid from a map:
 * 1. Marks visible `'solid'` placed objects as blocked using their tight `collisionBox` (never blocking transparent PNG margins when trimmed).
 * 2. Marks visible `'bridge'` placed objects as walkable (`blocked = false`) so bridges cleanly span water/obstacles.
 */
export function buildNavGrid(map: MapData, thingFlags: Record<string, Record<string, string | number | boolean>> = {}): NavGrid {
  const grid = NavGrid.covering(mapArea(map), map.tile)
  const objects = mapObjects(map.layers)
  const bridges: ObjectLayerData[] = []

  for (const obj of objects) {
    if (isBeingMapObject(obj)) continue
    const flags = thingFlags[placedKey({ map: map.id, id: obj.id })] ?? {}
    const state = resolveObjectState(obj, flags)
    if (!obj.visible || !state.visible) continue
    if (state.collision === 'solid') {
      applyObjectFootprint(grid, map, obj, true)
    } else if (state.collision === 'bridge') {
      bridges.push(obj)
    }
  }

  for (const bridge of bridges) {
    applyObjectFootprint(grid, map, bridge, false)
  }

  return grid
}

/** Converts Euclidean pixel distance between two map points to in-world feet. */
export function pointsDistanceFeet(a: Point, b: Point, tileWidth: number, tileFeet: number): number {
  return (Math.hypot(b.x - a.x, b.y - a.y) / Math.max(1, tileWidth)) * Math.max(1, tileFeet)
}
