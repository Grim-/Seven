import type { Size } from '@shared/shapes'
import { ViewCamera, type View, type ZoomLimits } from '../../space/ViewCamera'

/** How many of the map's tiles fill the frame across at the nearest zoom. */
const NEAREST_TILES = 8

/**
 * The world map's camera: zoomed out no further than the whole map layer fitted, in no nearer than a few of its tiles
 * across, and the edge of the map holding the view back. Keys, buttons and the minimap steer it.
 */
export class MapCamera extends ViewCamera {
  constructor(private readonly tile: Size) {
    super()
  }

  override get holdsEdge(): boolean {
    return true
  }

  override limits(fit: View, frame: Size): ZoomLimits {
    const nearest = frame.w / (this.tile.w * NEAREST_TILES)
    return { min: fit.scale, max: Math.max(fit.scale, nearest) }
  }
}
