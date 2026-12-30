import { useMemo } from 'react'
import { insideArea, insidesInView, type PlaceInside } from '@shared/game/placeInsides'
import { ViewArea, ViewZoom, useViewArea, useViewZoom } from '../space/viewZoom'
import { HeldMapLayers } from './HeldLayers'
import { MapLoadGate, useMapLoadGate } from './MapLoadGate'
import { LayerStack } from './LayerStack'
import { FarMapPicture } from './FarMapPicture'
import { MapObjects } from './mapObjects'
import { useHeldMap } from './useMap'
import { mapSpace } from '@shared/mapLayers/completeMap'

const NO_OBJECT_HANDLERS = {}

/** The space one place's door leads to, drawn over its entrance, held a chunk at a time while it is shown and let go once it isn't. */
function InsideMap({ world, inside }: { world: string; inside: PlaceInside }) {
  const parentGate = useMapLoadGate()
  const held = useHeldMap(world, inside.outline)
  const zoom = useViewZoom()
  const area = useViewArea()
  const seen = useMemo(() => (area ? insideArea(inside, area) : null), [area, inside])
  const space = inside.door.destinationLayer
  const map = useMemo(() => (held ? mapSpace(held.outline, space) : null), [held, held?.outline, space])
  if (!held || !map) return null
  const { box, inner, scale } = inside
  return (
    <div
      className="pointer-events-none absolute left-0 top-0 origin-top-left overflow-hidden"
      style={{ transform: `translate(${box.x}px, ${box.y}px) scale(${scale})`, width: inner.w, height: inner.h }}
    >
      {/* The map inside is drawn from its own 0,0, which its corner need not be. */}
      <div className="absolute" style={{ left: -inner.x, top: -inner.y }}>
        <ViewZoom.Provider value={zoom * scale}>
          <ViewArea.Provider value={seen}>
            <MapObjects.Provider value={NO_OBJECT_HANDLERS}>
              <MapLoadGate.Provider value={parentGate && !parentGate.settled ? parentGate : null}>
                <HeldMapLayers held={held} space={space} isNested>
                  <FarMapPicture map={map} />
                  <LayerStack map={map} />
                </HeldMapLayers>
              </MapLoadGate.Provider>
            </MapObjects.Provider>
          </ViewArea.Provider>
        </ViewZoom.Provider>
      </div>
    </div>
  )
}

/** The maps inside places, each drawn over its entrance once it is big enough on screen, and only while in view. */
export function PlaceInsides({ world, insides }: { world: string; insides: readonly PlaceInside[] }) {
  const zoom = useViewZoom()
  const area = useViewArea()
  return (
    <>
      {insidesInView(insides, zoom, area).map((inside) => (
        <InsideMap key={inside.place} world={world} inside={inside} />
      ))}
    </>
  )
}
