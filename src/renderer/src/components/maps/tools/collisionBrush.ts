import type { MapLayerData, MapSpace, TileLayerData } from '@shared/maps'
import { collisionLayersIn } from '@shared/mapLayers'
import { tileLayersIn } from '@shared/mapLayers/tileLayers'
import { BRUSH_PAINT_MODE } from './paintModes/defs/BrushPaintMode'
import type { PaintBrushOptions } from './paintModes/PaintTarget'

/** The Collision tool's brush: the collision type it paints, and how it paints. */
export interface CollisionBrushOptions extends PaintBrushOptions {
  /** The collision type it paints; null when it holds none. Erasing gives tiles back their own type. */
  type: string | null
}

/** The Collision tool's id, which its keys' keybind ids are built on. */
export const COLLISION_TOOL_ID = 'collision'

export function defaultCollisionBrush(): CollisionBrushOptions {
  return { type: null, mode: BRUSH_PAINT_MODE.id, size: 1, shape: 'square', falloff: 0, density: 1 }
}

/** The map layer holding the collision painted where the active tile layer is: the one that holds that tile layer. */
export function collisionLayerOf(map: MapSpace, active: TileLayerData | null): MapLayerData | null {
  if (!active) return null
  return collisionLayersIn(map.layers).find((l) => tileLayersIn(l.layers).some((t) => t.id === active.id)) ?? null
}
