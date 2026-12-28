import type { WorldMapOutline } from '../mapLayers'
import { mapSpace, mapSpaces } from '../mapLayers/completeMap'
import { mapBounds, mapObjects, objectCenter, type MapLayer } from '../maps'
import { boundsHold, type Bounds, type Point } from '../shapes'
import type { PlaceDoor, PlaceEntrance } from './geography'

/** How wide (screen pixels) a place's entrance must be on screen before the map inside it is drawn there. */
export const INSIDE_SHOWN_PIXELS = 96

/** A place's own map, drawn over its entrance on the map outside it. */
export interface PlaceInside {
  place: string
  /** The entrance object it is drawn over. */
  object: string
  /** The door it is entered by. */
  door: PlaceDoor
  /** The map inside, held a chunk at a time while it is looked at. */
  outline: WorldMapOutline
  /** All of the map inside, in its own pixels (it may start left of or above its 0,0). */
  inner: Bounds
  /** Where the map inside is drawn, in the outer map's pixels: fitted inside the entrance, keeping its shape. */
  box: Bounds
  /** Outer map pixels per inner map pixel. */
  scale: number
}

/** Where a spot of the outer map falls inside a place: the place, and the spot on its own map. */
export interface InsideSpot {
  inside: PlaceInside
  at: Point
}

/**
 * The places entered from this map that have a map of their own, each fitted over its entrance object. A place whose
 * doors lead nowhere the world has stays its entrance object's picture.
 */
export function placeInsides(entrances: Readonly<Record<string, PlaceEntrance>>, layers: MapLayer[], outlines: readonly WorldMapOutline[]): PlaceInside[] {
  const objects = new Map(mapObjects(layers).map((o) => [o.id, o]))
  return Object.entries(entrances).flatMap(([place, entry]) => {
    const object = objects.get(entry.object)
    if (!object?.visible) return []
    for (const door of entry.doors) {
      const outline = outlines.find((o) => o.use.map === door.destination)
      if (!outline || !mapSpaces(outline.use.instance).some((l) => l.id === door.destinationLayer)) continue
      const inner = mapBounds(mapSpace(outline.use.instance, door.destinationLayer))
      const center = objectCenter(object, layers)
      const w = object.size.w * object.scale
      const h = object.size.h * object.scale
      const scale = Math.min(w / Math.max(1, inner.w), h / Math.max(1, inner.h))
      const box = { x: center.x - (inner.w * scale) / 2, y: center.y - (inner.h * scale) / 2, w: inner.w * scale, h: inner.h * scale }
      return [{ place, object: entry.object, door, outline, inner, box, scale }]
    }
    return []
  })
}

/** Whether a place's map is drawn at this zoom (screen pixels per outer map pixel). */
export const insideShown = (inside: PlaceInside, zoom: number): boolean => inside.box.w * zoom >= INSIDE_SHOWN_PIXELS

const overlaps = (a: Bounds, b: Bounds): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/** The places drawn at this zoom and in view (outer map pixels; null for the whole map). */
export function insidesInView(insides: readonly PlaceInside[], zoom: number, area: Bounds | null): PlaceInside[] {
  return insides.filter((inside) => insideShown(inside, zoom) && (!area || overlaps(inside.box, area)))
}

/** The spot under `at` (outer map pixels) on a place's map drawn at this zoom, if any. */
export function insideAt(insides: readonly PlaceInside[], zoom: number, at: Point): InsideSpot | null {
  for (const inside of insides) {
    if (insideShown(inside, zoom) && boundsHold(inside.box, at)) return { inside, at: insidePoint(inside, at) }
  }
  return null
}

/** Where a point of the outer map falls on the map inside. */
function insidePoint({ inner, box, scale }: PlaceInside, at: Point): Point {
  return { x: inner.x + (at.x - box.x) / scale, y: inner.y + (at.y - box.y) / scale }
}

/** What is on screen as the map inside sees it, from what the outer map sees (outer map pixels). */
export function insideArea(inside: PlaceInside, area: Bounds): Bounds {
  return { ...insidePoint(inside, area), w: area.w / inside.scale, h: area.h / inside.scale }
}
