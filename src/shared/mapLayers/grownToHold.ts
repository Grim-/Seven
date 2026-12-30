import { changeLayer, childLayers, type MapData, type MapLayer, type MapLayerData, type SpaceListed, type SpaceLists, type WorldMapUse } from '../maps'
import { shapeBounds, type Bounds, type Point } from '../shapes'
import { areaAround, areaUnder } from './area'
import type { TileArea } from './collision'
import { grownLayer, mapSpaces } from './completeMap'
import { mapLayerType } from './registry'

const sameBox = (a: Bounds, b: Bounds): boolean => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h
const pointBox = (at: Point): Bounds => ({ x: at.x, y: at.y, w: 0, h: 0 })

/** Something standing in a space, and the box it takes up (a point's has no size). */
export interface ThingBox {
  name: string
  box: Bounds
}

/** What each sort of thing listed in a space is called, and its box (`null` for non-spatial records such as signal wires). */
const LISTED: { readonly [K in keyof SpaceLists]: (thing: SpaceLists[K]) => ThingBox | null } = {
  triggers: (t) => ({ name: t.name, box: shapeBounds(t.shape) }),
  spawners: (s) => ({ name: s.name, box: pointBox(s.at) }),
  spawnPoints: (p) => ({ name: p.label, box: pointBox(p.at) }),
  links: () => null
}

function listedBoxes<K extends keyof SpaceLists>(layer: MapLayerData, key: K, into: Map<string, ThingBox>): void {
  const lists: SpaceListed = layer
  const list: SpaceLists[K][] = lists[key] ?? []
  for (const thing of list) {
    const box = LISTED[key](thing)
    if (box) into.set(`${key}:${thing.id}`, box)
  }
}

/** The box (in its pixels) of everything standing in a space: its pictures, props, shapes and what is listed in it, each by a key of its own. */
export function thingBoxes(map: MapData, layer: MapLayerData): Map<string, ThingBox> {
  const out = new Map<string, ThingBox>()
  const walk = (layers: readonly MapLayer[], x: number, y: number) => {
    for (const child of layers) {
      const type = mapLayerType(child)
      // A map layer in it is a space of its own.
      if (type.collision) continue
      const at = { x: x + child.offset.x, y: y + child.offset.y }
      const kids = childLayers(child)
      if (kids) {
        walk(kids, at.x, at.y)
        continue
      }
      const box = type.bounds(child, map)
      if (box) out.set(`layer:${child.id}`, { name: child.name, box: { ...box, x: at.x + box.x, y: at.y + box.y } })
    }
  }
  walk(layer.layers, 0, 0)
  listedBoxes(layer, 'triggers', out)
  listedBoxes(layer, 'spawners', out)
  listedBoxes(layer, 'spawnPoints', out)
  for (const [id, form] of Object.entries(layer.shapes ?? {})) out.set(`shape:${id}`, { name: id, box: shapeBounds(form) })
  return out
}

/** Whether nothing standing in a space can differ between two states of it: painting its tiles, collision or cells never does. */
function sameThings(map: MapData, a: MapLayerData, b: MapLayerData): boolean {
  if (a.triggers !== b.triggers || a.spawners !== b.spawners || a.spawnPoints !== b.spawnPoints || a.shapes !== b.shapes) return false
  const boxless = (layer: MapLayer) => mapLayerType(layer).bounds(layer, map) === null
  return a.layers.length === b.layers.length && a.layers.every((layer, i) => layer === b.layers[i] || (boxless(layer) && boxless(b.layers[i])))
}

/**
 * `after` with each map layer grown to hold whatever `after` put in it, moved or resized since `before`. What stands where
 * it did never grows a map, so a map trimmed past something stays trimmed. Called where an edit is made, as part of it.
 */
export function grownToHold(before: MapData, after: MapData): MapData {
  if (before.layers === after.layers) return after
  const old = new Map(mapSpaces(before).map((layer) => [layer.id, layer]))
  let next = after
  for (const layer of mapSpaces(after)) {
    const was = old.get(layer.id)
    if (!was || was === layer || sameThings(after, was, layer)) continue
    const stood = thingBoxes(before, was)
    let tiles: TileArea | null = null
    for (const [key, { box }] of thingBoxes(after, layer)) {
      const had = stood.get(key)?.box
      if (had && sameBox(had, box)) continue
      const own = areaUnder(box, after.tile)
      tiles = tiles ? areaAround(tiles, own) : own
    }
    if (tiles) next = withLayerGrown(next, layer, tiles)
  }
  return next
}

/** The map with one of its map layers grown to hold `tiles` too. */
function withLayerGrown(map: MapData, layer: MapLayerData, tiles: TileArea): MapData {
  const grown = grownLayer(layer, tiles)
  return grown === layer ? map : { ...map, layers: changeLayer(map.layers, layer.id, () => grown) }
}

/** The map with a map layer grown to hold a point in it; unchanged when it has no map layer by that id. */
export function grownToPoint(map: MapData, layerId: string, at: Point): MapData {
  const layer = mapSpaces(map).find((l) => l.id === layerId)
  return layer ? withLayerGrown(map, layer, areaUnder(pointBox(at), map.tile)) : map
}

/** `grownToHold` for a world's use of a map, which grows to hold the characters put on it or moved, too. */
export function worldMapGrown(before: WorldMapUse, after: WorldMapUse): WorldMapUse {
  let instance = grownToHold(before.instance, after.instance)
  if (before.stand !== after.stand) {
    for (const [token, { layer, at }] of Object.entries(after.stand)) {
      const was = before.stand[token]
      if (was && was.layer === layer && was.at.x === at.x && was.at.y === at.y) continue
      instance = grownToPoint(instance, layer, at)
    }
  }
  return instance === after.instance ? after : { ...after, instance }
}
