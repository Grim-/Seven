import { areaHolds } from './area'
import { COLLISION_CHUNK, chunkCorner, chunkKey, chunkKeyAt, chunkNumberAt, chunkOf, chunkPart, chunkSlot, tileNumber } from './chunk'
import { placedKey } from '../effects'
import { footprintTiles } from '../game/mapObjectFootprint'
import { childLayers, mapObjects, resolveObjectState, type MapData, type MapLayer, type MapLayerData, type TileLayerData, type Tileset } from '../maps'
import { mapLayerType } from './registry'
import { GID_MASK, tileLayersIn } from './tileLayers'
import { tileAt } from './tileGrid'

const LABELS_PER_CHUNK = COLLISION_CHUNK * COLLISION_CHUNK + 1

export interface TileArea {
  column: number
  row: number
  columns: number
  rows: number
}

/**
 * A map layer's collision patches, chunk by chunk: connected tiles of one collision type ('' for none) within a chunk.
 * Each chunk labels its own tiles when first read, so what is worked out follows what is read, never the layer's size;
 * a patch across chunks is followed with `TileFlood` (Fill).
 */
export interface CollisionPatches {
  /** The layer's area. */
  readonly area: TileArea
  /** The collision type at a tile, as the layer stands now. */
  typeAt: TypeAt
  /** Per chunk labelled (`chunkNumber`): each tile's local label (1-based), 0 outside the area. */
  readonly labels: Map<number, Uint16Array>
  /** Per chunk labelled: each local label's collision type, at label − 1. */
  readonly types: Map<number, string[]>
}

export type TypeAt = (column: number, row: number) => string

/** Per placed object (its `placedKey`), the flags its states read. */
export type ThingFlags = Record<string, Record<string, string | number | boolean>>

/** Each tile (`tileNumber`) a visible placed object covers, with that object's collision type in its current state; later objects win. */
function objectTypes(map: MapData, layer: MapLayerData, thingFlags: ThingFlags): Map<number, string> {
  const left = Math.round(layer.offset.x / Math.max(1, map.tile.w))
  const top = Math.round(layer.offset.y / Math.max(1, map.tile.h))
  const out = new Map<number, string>()
  for (const obj of mapObjects(map.layers)) {
    const state = resolveObjectState(obj, thingFlags[placedKey({ map: map.id, id: obj.id })] ?? {})
    if (!obj.visible || !state.visible || !state.collision) continue
    footprintTiles(map, obj, (c, r) => {
      const column = c - left
      const row = r - top
      if (areaHolds(layer.area, column, row)) out.set(tileNumber(column, row), state.collision)
    })
  }
  return out
}

/** A layer's own tile and painted-collision values, read wherever they are held (in the layer, or in what holds its chunks). */
export interface LayerReader {
  /** The gid at a tile of a tile layer (its own columns and rows), 0 for none. */
  tile(layer: TileLayerData, column: number, row: number): number
  /** The painted collision at a tile of a layer that holds collision (1-based into its types, 0 for none). */
  painted(layer: MapLayerData, column: number, row: number): number
  /** The keys of the chunks a layer keeps (its own chunks, held or not): any other chunk of it has nothing in it, and reads as empty without being held. */
  kept(layer: MapLayer): readonly string[]
}

/** Reads layers from the tiles and painted collision they hold themselves (chunks they don't hold read as empty). */
export const wholeLayers: LayerReader = {
  tile: (layer, column, row) => tileAt(layer, column, row),
  painted: (layer, column, row) => layer.collision.chunks[chunkKeyAt(column, row)]?.[chunkSlot(column, row)] ?? 0,
  kept: (layer) => Object.keys(mapLayerType(layer).stored?.split(layer as unknown as Record<string, unknown>).chunks ?? {})
}

/** The collision type ('' for none) at each tile of a layer that holds collision, as it stands with these object flags. */
export function collisionTypeReader(map: MapData, layer: MapLayerData, thingFlags: ThingFlags, reader: LayerReader = wholeLayers): TypeAt {
  const tiles = tileLayersIn(layer.layers).reverse()
  const sets: Tileset[] = [...map.tilesets].sort((a, b) => b.first - a.first)
  const tileType = (gid: number): string => {
    const set = sets.find((s) => s.first <= gid)
    return set?.collision?.[gid - set.first] ?? ''
  }
  const objects = objectTypes(map, layer, thingFlags)
  const { types } = layer.collision
  return (column, row) => {
    const object = objects.get(tileNumber(column, row))
    if (object !== undefined) return object
    const n = reader.painted(layer, column, row)
    if (n) return types[n - 1]
    for (const t of tiles) {
      const gid = reader.tile(t, column, row) & GID_MASK
      if (gid) return tileType(gid)
    }
    return ''
  }
}

const patchId = (chunk: number, label: number): number => chunk * LABELS_PER_CHUNK + label

const chunkOfPatch = (patch: number) => Math.floor(patch / LABELS_PER_CHUNK)

/** Labels one chunk's tiles by patch (connected tiles of one collision type), those inside the layer's area. */
function labelChunk(patches: CollisionPatches, chunk: number): void {
  const labels = new Uint16Array(COLLISION_CHUNK * COLLISION_CHUNK)
  const types: string[] = []
  patches.labels.set(chunk, labels)
  patches.types.set(chunk, types)
  const part = chunkPart(patches.area, chunkKey(...chunkOf(chunk)))
  if (!part) return
  const { column: x0, row: y0, columns: w, rows: h } = part
  const slotOf = (at: number) => chunkSlot(x0 + (at % w), y0 + Math.floor(at / w))
  const local: string[] = new Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) local[y * w + x] = patches.typeAt(x0 + x, y0 + y)
  const stack: number[] = []
  for (let start = 0; start < w * h; start++) {
    if (labels[slotOf(start)]) continue
    const type = local[start]
    types.push(type)
    const label = types.length
    labels[slotOf(start)] = label
    stack.push(start)
    while (stack.length) {
      const at = stack.pop() as number
      const x = at % w
      const y = Math.floor(at / w)
      const near = [x > 0 ? at - 1 : -1, x < w - 1 ? at + 1 : -1, y > 0 ? at - w : -1, y < h - 1 ? at + w : -1]
      for (const n of near) {
        if (n < 0 || local[n] !== type) continue
        const slot = slotOf(n)
        if (labels[slot]) continue
        labels[slot] = label
        stack.push(n)
      }
    }
  }
}

/** Labels a chunk if it isn't yet. */
function labelled(patches: CollisionPatches, chunk: number): void {
  if (!patches.labels.has(chunk)) labelChunk(patches, chunk)
}

/**
 * Patches of a map layer as it stands with these object flags (placed objects in their current state cover the ground
 * under them). Nothing is labelled until it is read: each chunk is labelled the first time a tile of it is asked for.
 */
export function collisionPatches(map: MapData, layer: MapLayerData, thingFlags: ThingFlags, reader: LayerReader = wholeLayers): CollisionPatches {
  return {
    area: layer.area,
    typeAt: collisionTypeReader(map, layer, thingFlags, reader),
    labels: new Map(),
    types: new Map()
  }
}

/**
 * Updates the patches after tiles, collision, or an object (moved, or its state changed) changed in these chunks (keys
 * `"<column>,<row>"`): those that were labelled are labelled again, reading only those; the others are labelled when read.
 */
export function repaintCollisionPatches(patches: CollisionPatches, map: MapData, layer: MapLayerData, thingFlags: ThingFlags, keys: readonly string[], reader: LayerReader = wholeLayers): void {
  patches.typeAt = collisionTypeReader(map, layer, thingFlags, reader)
  for (const key of keys) {
    const chunk = chunkNumberAt(...chunkCorner(key))
    if (patches.labels.has(chunk)) labelChunk(patches, chunk)
  }
}

/** Every layer that holds collision, in drawing order, including those inside groups and inside each other. */
export function collisionLayersIn(layers: readonly MapLayer[]): MapLayerData[] {
  return layers.flatMap((l) => {
    const own = mapLayerType(l).collision?.(l)
    if (own) return [own, ...collisionLayersIn(own.layers)]
    const kids = childLayers(l)
    return kids ? collisionLayersIn(kids) : []
  })
}

/**
 * The tile's patch within its own chunk (a `TileFlood` follows it across chunk borders); its chunk is labelled first if
 * it isn't yet. It only changes when that chunk is repainted, so holders of many tiles can keep it. Null outside the layer.
 */
export function chunkPatchAt(patches: CollisionPatches, column: number, row: number): number | null {
  if (!areaHolds(patches.area, column, row)) return null
  const chunk = chunkNumberAt(column, row)
  labelled(patches, chunk)
  return patchId(chunk, patches.labels.get(chunk)![chunkSlot(column, row)])
}

/** A patch's collision type ('' for none). */
export function patchType(patches: CollisionPatches, patch: number): string {
  const chunk = chunkOfPatch(patch)
  labelled(patches, chunk)
  return patches.types.get(chunk)![(patch % LABELS_PER_CHUNK) - 1]
}
