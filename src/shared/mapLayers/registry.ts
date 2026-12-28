import { notFound } from '../errors'
import type { LayerBase, MapData, MapLayer, MapLayerData } from '../maps'
import type { Bounds } from '../shapes'
import type { ChunkGrid } from './chunkGrid'
import type { TilesKept } from './tilesKept'
import type { StreamedJson } from '../jsonStream'

/**
 * What a kind of map layer is, in the map's own model: how it is read back, how far it reaches,
 * the pictures it shows, how it resizes and whether it is part of the ground. How it is drawn and
 * painted is the window's (`renderer/.../maps/layerTypes.ts`).
 */
export interface MapLayerType<L extends MapLayer = MapLayer> {
  readonly kind: L['kind']
  /** The stored layer read back, or null when it can't stand (a picture layer with no picture). */
  clean(raw: Record<string, unknown>, base: LayerBase): L | null
  /** The box it takes up, from its offset; null when it has none of its own (tiles reach as far as their map layer says). */
  bounds(layer: L, map: MapData): Bounds | null
  /** The pictures it shows. */
  pictures(layer: L): string[]
  /** It, with only what `keep` keeps left of its tiles, paint and cells; a map layer's own area stays as it is. */
  trimmed(layer: L, keep: TilesKept): L
  /** Part of the map's ground (the cells follow it), not something standing on it. */
  readonly ground: boolean
  /** When it holds collision: itself, as the map layer its collision patches are worked out on. */
  collision?(layer: L): MapLayerData
  /** When it keeps parts of itself in the map's chunks: how a stored layer gives them up, kept one file per chunk, and takes them back. */
  readonly stored?: StoredChunks
  /** With `stored`: how its layer joined with every chunk is written as JSON a chunk at a time (`JsonWriter`), never joined whole. */
  readonly streamedJoin?: StreamedJoin
}

/** One field of a cleaned layer that holds what the layer's chunks hold, made to be written a chunk at a time. */
export interface ChunkField {
  /** Where the field is in the cleaned layer; a field the cleaned layer hasn't is left as it is. */
  readonly path: readonly string[]
  /**
   * The field with every chunk in, as joining them all and cleaning would make it: `kept` is the stored layer's own part
   * (from `split`), `cleaned` the layer cleaned with only its stand-in chunk in, `keys` its chunks in order, each read
   * alone by `part` when written; `most` is how many chunks may be held at once.
   */
  streamed(kept: Record<string, unknown>, cleaned: Record<string, unknown>, keys: readonly string[], part: (key: string) => unknown, most: number): StreamedJson
}

/** How a layer kept by chunk is written whole a chunk at a time: the chunk it is cleaned with (to be sound), and the fields its chunks fill. */
export interface StreamedJoin {
  /** The one chunk the layer is joined and cleaned with to stand for them all, or null when it cleans with none. */
  standIn(kept: Record<string, unknown>, keys: readonly string[], part: (key: string) => unknown): string | null
  readonly fields: readonly ChunkField[]
}

/** A stored layer's parts kept by chunk (`"<chunk column>,<chunk row>"`, the map's one chunking, `COLLISION_CHUNK`). */
export interface StoredChunks {
  /** What stays in the map's own file, and each chunk's part (none for a chunk with nothing in it). */
  split(layer: Record<string, unknown>): { kept: Record<string, unknown>; chunks: Record<string, unknown> }
  /**
   * The stored layer with its chunks put back (any part it still keeps itself stays); `gone` names chunks the layer
   * already has put in that are taken out again (left empty), so a joined layer can be changed by only what changed.
   */
  join(layer: Record<string, unknown>, chunks: Record<string, unknown>, gone?: readonly string[]): Record<string, unknown>
  /** Throws unless these chunks (some of them, from an edit) are sound parts of the stored layer `kept` (its own part, from `split`). */
  check(kept: Record<string, unknown>, chunks: Record<string, unknown>): void
  /**
   * Whether chunks kept for `was` (its own part, from `split`) still mean the same for `now`: if not, an edit between them
   * changes every chunk. How big the layer is never matters: a chunk means the same in a map of any size.
   */
  sameChunking(was: Record<string, unknown>, now: Record<string, unknown>): boolean
  /**
   * Every grid the layer keeps by chunk, by name, as a `ChunkGrid` over the chunks it holds (`holds` says which are held;
   * every one when not given; a grid that knows what it holds, as a made map does, goes by that): what generic code reads
   * and writes a layer's cells through, never its fields.
   */
  grids(layer: Record<string, unknown>, holds?: (key: string) => boolean): Record<string, ChunkGrid<number>>
  /** The layer with grids `grids` gave (some of them, by name, changed) put back; throws for a name it hasn't. */
  withGrids(layer: Record<string, unknown>, grids: Record<string, ChunkGrid<number>>): Record<string, unknown>
  /**
   * For a layer type that kept a stored part whole before it was kept by chunk: whether a stored layer is still kept so
   * (`kept`), and that layer in its chunked form (`fromWhole`, as `split` would give it). Read only by the conversion that
   * moves such maps on, and by importing a bundle made before; never by a store.
   */
  keptWhole?(layer: Record<string, unknown>): boolean
  fromWhole?(layer: Record<string, unknown>): { kept: Record<string, unknown>; chunks: Record<string, unknown> }
}

const types = new Map<string, MapLayerType>()

export function registerMapLayerType<L extends MapLayer>(type: MapLayerType<L>): void {
  types.set(type.kind, type as unknown as MapLayerType)
}

/** The type of a stored layer kind, or null when no type reads it. */
export function findMapLayerType(kind: string): MapLayerType | null {
  return types.get(kind) ?? null
}

export function mapLayerType(layer: MapLayer): MapLayerType {
  const type = types.get(layer.kind)
  if (!type) throw notFound(new Error(`No map layer type "${layer.kind}".`))
  return type
}

/** The layers in a layer trimmed with it (`MapLayerType.trimmed`); a map layer among them is a space of its own, and stays as it is. */
export function trimmedLayers(layers: readonly MapLayer[], keep: TilesKept): MapLayer[] {
  return layers.map((layer) => {
    const type = mapLayerType(layer)
    return type.collision ? layer : type.trimmed(layer, keep)
  })
}
