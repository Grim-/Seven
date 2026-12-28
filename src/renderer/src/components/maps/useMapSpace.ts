import { useMemo, useState } from 'react'
import type { MapData, MapLayerData, MapSpace, MapSpot } from '@shared/maps'
import { mapSpace, mapSpaces } from '@shared/mapLayers/completeMap'
import { useViewPlace } from '../../lib/viewPlace'
import type { ViewFocus } from '../space/Viewport'
import { keepLayerView, mapLayerFocus } from './mapLayerFocus'

/** The space a view of a map shows, its camera moves, and the ways to another. */
export interface MapSpaceView {
  /** The space shown (one map layer of the map, at its own 0,0); null for a map with no map layer. */
  space: MapSpace | null
  /** The camera move last asked for, for the viewport's `focus`. */
  focus: ViewFocus | null
  /** Goes to a map layer: the view left is kept for the one left, and the one gone to is looked at where it last was. */
  goTo(layer: MapLayerData): void
  /** Looks at a spot: its map layer (gone to as `goTo` goes), centred on its point. */
  lookAt(spot: MapSpot): void
}

/**
 * The one space of `map` a viewport (`place`, as given to it) shows, remembered between visits, and switching to
 * another with its camera remembered per space: what every studio and Play use. `first`, given, is looked at to start
 * with. A space the map no longer has falls back to its first.
 */
export function useMapSpace(map: MapData | null, place: string, first: MapSpot | null = null): MapSpaceView {
  const [picked, setPicked] = useViewPlace<string | null>(`${place}.space`, null)
  // What the view was opened on wins over the space remembered, until another is picked.
  const [opened, setOpened] = useState<string | null>(first?.layer ?? null)
  const [focus, setFocus] = useState<ViewFocus | null>(() => (first ? { at: first.at, seq: 1 } : null))
  const layers = map?.layers
  const spaces = useMemo(() => (map ? mapSpaces(map) : []), [layers])
  const wanted = opened ?? picked
  const id = (spaces.find((s) => s.id === wanted) ?? spaces[0])?.id ?? null
  const space = useMemo(() => (map && id ? mapSpace(map, id) : null), [map, id])
  const pick = (layer: string) => {
    setOpened(null)
    setPicked(layer)
  }
  const goTo = (layer: MapLayerData) => {
    if (!map || layer.id === id) return
    // Kept here, not while the state is worked out: that runs during a render, where nothing else may change.
    keepLayerView(place, id)
    pick(layer.id)
    setFocus((was) => mapLayerFocus(place, map, layer, (was?.seq ?? 0) + 1))
  }
  const lookAt = (spot: MapSpot) => {
    if (!map) return
    const to = spaces.find((s) => s.id === spot.layer)
    if (!to) return
    if (to.id !== id) {
      keepLayerView(place, id)
      pick(to.id)
    }
    setFocus((was) => ({ at: spot.at, seq: (was?.seq ?? 0) + 1 }))
  }
  return { space, focus, goTo, lookAt }
}
