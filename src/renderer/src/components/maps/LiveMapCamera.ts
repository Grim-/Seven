import type { Size } from '@shared/shapes'
import { ViewCamera, type View, type ZoomLimits } from '../space/ViewCamera'
import { fitScale } from '../space/viewMotion'

/** The most tiles Play shows along the longer side of its stage; a studio zooms further out only to show a bigger map (or stamp) whole. */
export const LIVE_VIEW_TILES = 512

/** How many tiles fill the frame across at the nearest zoom, however big the map is. */
const NEAREST_TILES = 8

/**
 * How far a map drawn from its real tiles may zoom, in the studios and on Play's stage alike: out to
 * `LIVE_VIEW_TILES` (`LiveMapCamera` lets a studio go further), and in to a few tiles however big the map is; `plain` is what the camera would allow without it.
 */
export function liveZoomLimits(plain: ZoomLimits, frame: Size, tile: Size): ZoomLimits {
  const min = Math.max(plain.min, frame.w / (tile.w * LIVE_VIEW_TILES), frame.h / (tile.h * LIVE_VIEW_TILES))
  return { min, max: Math.max(min, plain.max, frame.w / (tile.w * NEAREST_TILES)) }
}

/**
 * The camera of a map drawn from its real tiles, to work on: it zooms out to `LIVE_VIEW_TILES`, and further when `whole`
 * is bigger than that.
 */
export class LiveMapCamera extends ViewCamera {
  /** What can always be zoomed out to be seen whole (map pixels), for a map with an overview to draw it from; null for none. */
  whole: Size | null = null

  constructor(private readonly tile: Size) {
    super()
  }

  override limits(fit: View, frame: Size): ZoomLimits {
    const live = liveZoomLimits(super.limits(fit, frame), frame, this.tile)
    return this.whole ? { ...live, min: Math.min(live.min, fitScale(this.whole, frame)) } : live
  }
}
