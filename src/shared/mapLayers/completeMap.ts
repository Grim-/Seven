import { notFound } from '../errors'
import type { MapSubdivision } from '../game/geography'
import { boundsCenter } from '../shapes'
import { ANY_ZOOM, changeLayer, childLayers, withChildren, type MapData, type MapLayer, type MapLayerData, type MapSpace, type MapSpot, type SpaceListed, type SpaceLists, type TileLayerData } from '../maps'
import { areaAround, areaBounds, areaFrom0, checkArea, sameArea, tilesArea } from './area'
import { tileOf } from './chunk'
import { collisionLayersIn, type TileArea } from './collision'
import { tileAt } from './tileGrid'
import { tileLayersIn } from './tileLayers'

/** A new complete map layer, `columns` × `rows` from tile 0,0: its own ground tiles (empty), no painted collision, no cells yet. */
export function completeMapLayer(name: string, columns: number, rows: number): MapLayerData {
  return completeMapHolding(name, areaFrom0(columns, rows), [
    {
      id: crypto.randomUUID(),
      kind: 'tiles',
      name: 'Ground',
      visible: true,
      opacity: 1,
      offset: { x: 0, y: 0 },
      zoom: ANY_ZOOM,
      chunks: {}
    }
  ])
}

/** A complete map layer holding `layers` as they are (an imported map's), no painted collision, no cells yet. */
export function completeMapHolding(name: string, area: TileArea, layers: MapLayer[]): MapLayerData {
  checkArea(area, name)
  return { id: crypto.randomUUID(), kind: 'map', name, visible: true, opacity: 1, offset: { x: 0, y: 0 }, zoom: ANY_ZOOM, area, layers, collision: { types: [], chunks: {} } }
}

/** The complete map a layer belongs to: itself when it is one, else the innermost map layer holding it; null when none does. */
export function mapLayerHolding(layers: readonly MapLayer[], layerId: string): MapLayerData | null {
  for (const map of collisionLayersIn(layers).reverse()) {
    if (map.id === layerId || containsLayer(map.layers, layerId)) return map
  }
  return null
}

function containsLayer(layers: readonly MapLayer[], layerId: string): boolean {
  return layers.some((l) => l.id === layerId || containsLayer(childLayers(l) ?? [], layerId))
}

/** A map's complete map by id; refused when it has none by that id. */
export function completeMapOf(map: MapData, layerId: string): MapLayerData {
  const found = collisionLayersIn(map.layers).find((l) => l.id === layerId)
  if (!found) throw new Error(`${map.name} has no map layer "${layerId}".`)
  return found
}

/** A map's map layers (its spaces), in order. */
export function mapSpaces(map: MapData): MapLayerData[] {
  return collisionLayersIn(map.layers)
}

/** One sort of thing placed in one space. */
function thingsOf<K extends keyof SpaceLists>(layer: MapLayerData, key: K): SpaceLists[K][] {
  const lists: SpaceListed = layer
  return lists[key] ?? []
}

/** One sort of thing placed in a map, gathered from every one of its spaces (each id is the map's own). */
export function thingsInSpaces<K extends keyof SpaceLists>(map: MapData, key: K): SpaceLists[K][] {
  return mapSpaces(map).flatMap((layer) => thingsOf(layer, key))
}

/** Where arrivals stand on a map with no place to arrive at: its default spawn point (in any map layer), else its first; null when it has none. */
export function mapSpawnSpot(map: MapData): MapSpot | null {
  const points = mapSpaces(map).flatMap((layer) => (layer.spawnPoints ?? []).map((point) => ({ layer: layer.id, point })))
  const found = points.find((p) => p.point.isDefault) ?? points[0]
  return found ? { layer: found.layer, at: found.point.at } : null
}

/** The middle of a map's first map layer; refused when it has none. */
export function mapMiddle(map: MapData): MapSpot {
  const first = mapSpaces(map)[0]
  if (!first) throw new Error(`${map.name} has no map layer.`)
  return { layer: first.id, at: boundsCenter(areaBounds(first.area, map.tile)) }
}

/** The map layer holding a placed thing of one sort; null when no space has it. */
export function spaceHolding<K extends keyof SpaceLists>(map: MapData, key: K, id: string): MapLayerData | null {
  return mapSpaces(map).find((layer) => thingsOf(layer, key).some((thing) => thing.id === id)) ?? null
}

/** The map with one sort of thing in the space holding thing `id` changed by `edit`; refused when no space has it. */
export function changeThingsHolding<K extends keyof SpaceLists>(map: MapData, key: K, id: string, edit: (list: SpaceLists[K][]) => SpaceLists[K][]): MapData {
  const space = spaceHolding(map, key, id)
  if (!space) throw notFound(new Error(`No map layer of ${map.name} has "${id}".`))
  return changeMapSpace(map, space.id, (s) => {
    const lists: SpaceListed = s
    return { ...s, [key]: edit(lists[key] ?? []) }
  })
}

/** One map layer of a map as a map of its own (`MapSpace`); refused when the map has none by that id. */
export function mapSpace(map: MapData, layerId: string): MapSpace {
  const { shapes, triggers, spawners, spawnPoints, links, farPicture, ...bare } = completeMapOf(map, layerId)
  return {
    ...map,
    space: bare.id,
    layers: [{ ...bare, offset: { x: 0, y: 0 } }],
    ...(shapes ? { shapes } : {}),
    ...(triggers ? { triggers } : {}),
    ...(spawners ? { spawners } : {}),
    ...(spawnPoints ? { spawnPoints } : {}),
    ...(links ? { links } : {}),
    ...(farPicture ? { farPicture } : {})
  }
}

/** `mapSpace`, or null when the map has no map layer by that id: for what follows a map whose layers come and go. */
export const findMapSpace = (map: MapData, layerId: string): MapSpace | null =>
  mapSpaces(map).some((layer) => layer.id === layerId) ? mapSpace(map, layerId) : null

/** The map with one space as `space` has it: its map layer, what is placed in it, and the map's own fields. */
export function withMapSpace(map: MapData, space: MapSpace): MapData {
  const { space: id, shapes, triggers, spawners, spawnPoints, links, farPicture, layers, ...whole } = space
  const edited = collisionLayersIn(layers).find((l) => l.id === id)
  if (!edited) throw new Error(`${space.name}'s space "${id}" lost its map layer.`)
  const { shapes: _s, triggers: _t, spawners: _p, spawnPoints: _o, links: _l, farPicture: _f, ...bare } = edited
  return {
    ...whole,
    layers: changeLayer(map.layers, id, (old) => ({
      ...bare,
      offset: old.offset,
      ...(shapes ? { shapes } : {}),
      ...(triggers ? { triggers } : {}),
      ...(spawners ? { spawners } : {}),
      ...(spawnPoints ? { spawnPoints } : {}),
      ...(links ? { links } : {}),
      ...(farPicture ? { farPicture } : {})
    }))
  }
}

/** The space with what is directly in its map layer changed by `edit` (what is placed in a space goes in its map layer). */
export function changeSpaceLayers(space: MapSpace, edit: (layers: MapLayer[]) => MapLayer[]): MapSpace {
  return { ...space, layers: changeLayer(space.layers, space.space, (own) => withChildren(own, edit(childLayers(own) ?? []))) }
}

/** Changes one space of a map, as `withMapSpace` puts it back. */
export function changeMapSpace(map: MapData, layerId: string, edit: (space: MapSpace) => MapSpace): MapData {
  return withMapSpace(map, edit(mapSpace(map, layerId)))
}

/**
 * A map layer big enough to hold `tiles` too; itself when it already is. Only its area changes: every chunk, cell and
 * thing in it is the same object, where it was. Called where an edit is made, never when a map is read.
 */
export function grownLayer(layer: MapLayerData, tiles: TileArea): MapLayerData {
  const area = areaAround(layer.area, tiles)
  if (sameArea(area, layer.area)) return layer
  checkArea(area, layer.name)
  return { ...layer, area }
}

/** `grownLayer` for a space: itself when it already holds `tiles`. */
export function growTo(space: MapSpace, tiles: TileArea): MapSpace {
  const own = completeMapOf(space, space.space)
  const grown = grownLayer(own, tiles)
  return grown === own ? space : { ...space, layers: changeLayer(space.layers, own.id, () => grown) }
}

/**
 * The map with a tile layer's `tiles` (`tileNumber`) edited, its map layer grown to hold those of them that now have a
 * tile (so erasing never grows it). `edit` may put tiles past the map layer's area; nothing else it gives grows the map.
 * Unchanged when the map has no such tile layer in a map layer.
 */
export function withTilesEdited(map: MapData, tileLayer: string, tiles: readonly number[], edit: (layer: TileLayerData) => TileLayerData): MapData {
  const holding = mapLayerHolding(map.layers, tileLayer)
  const own = holding && tileLayersIn(holding.layers).find((l) => l.id === tileLayer)
  if (!holding || !own || !tiles.length) return map
  const edited = edit(own)
  if (edited === own) return map
  const added = tilesArea(tiles.filter((tile) => tileAt(edited, ...tileOf(tile)) > 0))
  const filled: MapLayerData = { ...holding, layers: changeLayer(holding.layers, tileLayer, () => edited) }
  const grown = added ? grownLayer(filled, added) : filled
  return { ...map, layers: changeLayer(map.layers, holding.id, () => grown) }
}

/** The map with a new, empty space `columns` × `rows` after the ones it has. Returns the map and its map layer. */
export function withNewSpace(map: MapData, name: string, columns: number, rows: number): { map: MapData; layer: MapLayerData } {
  const layer = completeMapLayer(name, columns, rows)
  return { map: { ...map, layers: [...map.layers, layer] }, layer }
}

/** Removes one map layer (space) from `map`. Refuses when it is the map's last map layer or does not exist. */
export function withoutSpace(map: MapData, layerId: string): MapData {
  completeMapOf(map, layerId)
  if (mapSpaces(map).length <= 1) throw new Error(`Cannot delete the last map layer of ${map.name}.`)
  const strip = (list: MapLayer[]): MapLayer[] =>
    list.flatMap((l) => {
      if (l.id === layerId) return []
      const kids = childLayers(l)
      return kids ? [withChildren(l, strip(kids))] : [l]
    })
  return { ...map, layers: strip(map.layers) }
}

/**
 * The map with one complete map's cells set (undefined takes them away). Cells holding none of their chunks, or chunks
 * with no cells, are still its cells: a map held a chunk at a time holds only some of them, and the rest are stored.
 */
export function withMapCells<M extends MapData>(map: M, layerId: string, cells: MapSubdivision | undefined): M {
  completeMapOf(map, layerId)
  return {
    ...map,
    layers: changeLayer(map.layers, layerId, (l) => {
      const { cells: _old, ...rest } = l as MapLayerData
      return (cells ? { ...rest, cells } : rest) as MapLayer
    })
  }
}

/** The map with everything standing in one complete map taken out, only its ground left: the layer itself, its name and its size stay. */
export function withSpaceCleared(map: MapData, layerId: string): MapData {
  const layer = completeMapOf(map, layerId)
  const ground = tileLayersIn(layer.layers)[0]
  const { shapes: _s, triggers: _t, spawners: _p, spawnPoints: _o, links: _l, farPicture: _f, ...bare } = layer
  return { ...map, layers: changeLayer(map.layers, layerId, () => ({ ...bare, layers: ground ? [ground] : [] })) }
}

/** The map with each of its map layers as `edit` gives it. */
export function withEachSpace(map: MapData, edit: (layer: MapLayerData) => MapLayerData): MapData {
  return { ...map, layers: eachSpaceIn(map.layers, edit) }
}

/** Layers with every map layer among them (at any depth) changed by `edit`. */
export function eachSpaceIn(layers: MapLayer[], edit: (layer: MapLayerData) => MapLayerData): MapLayer[] {
  const spaces = new Map(collisionLayersIn(layers).map((l) => [l.id, l]))
  const walk = (list: MapLayer[]): MapLayer[] =>
    list.map((l) => {
      const space = spaces.get(l.id)
      if (space) return edit(space)
      const kids = childLayers(l)
      return kids ? withChildren(l, walk(kids)) : l
    })
  return walk(layers)
}
