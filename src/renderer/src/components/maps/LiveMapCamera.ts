import type { Size } from '@shared/shapes'
import { ViewCamera, type View, type ZoomLimits } from '../space/ViewCamera'

/** The most tiles a live map shows along the longer side of its frame. */
export const LIVE_VIEW_TILES = 512

/** How many tiles fill the frame across at the nearest zoom, however big the map is. */
const NEAREST_TILES = 8

/**
 * How far a map drawn from its real tiles may zoom, in the studios and on Play's stage alike: never out past
 * `LIVE_VIEW_TILES`, and in to a few tiles however big the map is; `plain` is what the camera would allow without it.
 */
export function liveZoomLimits(plain: ZoomLimits, frame: Size, tile: Size): ZoomLimits {
  const min = Math.max(plain.min, frame.w / (tile.w * LIVE_VIEW_TILES), frame.h / (tile.h * LIVE_VIEW_TILES))
  return { min, max: Math.max(min, plain.max, frame.w / (tile.w * NEAREST_TILES)) }
}

/**
 * The camera of a map drawn from its real tiles, to work on: it never zooms out past `LIVE_VIEW_TILES`, so it only ever
 * reads the few chunks around where it looks, however big the map is. The whole map is seen on its overview (`MapOverview`).
 */
export class LiveMapCamera extends ViewCamera {
  constructor(private readonly tile: Size) {
    super()
  }

  override limits(fit: View, frame: Size): ZoomLimits {
    return liveZoomLimits(super.limits(fit, frame), frame, this.tile)
  }
}
