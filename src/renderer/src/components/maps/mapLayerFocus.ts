import type { MapData, MapLayerData } from '@shared/maps'
import { areaBounds } from '@shared/mapLayers/area'
import { boundsCenter } from '@shared/shapes'
import { peekViewPlace, setViewPlace } from '../../lib/viewPlace'
import type { ViewFocus } from '../space/Viewport'
import type { View } from '../space/ViewCamera'

/** Where a viewport (`place`, as given to it) last looked at one map layer of its map. */
const layerViewKey = (place: string, layer: string) => `viewport.${place}.layer.${layer}`

/** Keeps where a viewport (`place`) looks now as where it last looked at map layer `from`, for coming back to it. */
export function keepLayerView(place: string, from: string | null): void {
  const now = peekViewPlace<View | null>(`viewport.${place}`, null)
  if (from && now) setViewPlace(layerViewKey(place, from), now)
}

/**
 * The camera move for going to map layer `to` in a viewport (`place`): back to where it last looked at it (at the zoom
 * it had), else fitting it (every space is at its own 0,0). `keepLayerView` keeps the view being left.
 */
export function mapLayerFocus(place: string, map: MapData, to: MapLayerData, seq: number): ViewFocus {
  const box = areaBounds(to.area, map.tile)
  const at = boundsCenter(box)
  const size = { w: box.w, h: box.h }
  const back = peekViewPlace<View | null>(layerViewKey(place, to.id), null)
  return back ? { at, size, view: back, seq } : { at, size, seq }
}
