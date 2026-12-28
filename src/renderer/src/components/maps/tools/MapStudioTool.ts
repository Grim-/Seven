import type { MapGraph } from '@shared/mapGraphs'
import type { MapSpace, TileLayerData, Tileset } from '@shared/maps'
import { MAP_STUDIO_DOMAIN, MapTool, type MapToolContext } from './MapTool'
import type { TerrainCatalog } from '../TilesetTileThumb'
import type { CollisionTypeDef } from '@shared/game/core/catalog'

/** A shape stamped onto tiles in one click, armed from the generator. */
export interface ActiveTerrainStamp {
  width: number
  height: number
  mask: Uint8Array
  label?: string
}

/** What the generator hands a tool to place: the graph, run where it goes, the tileset it draws with, and its name. */
export interface GeneratedMap {
  graph: MapGraph
  tileset?: Tileset
  label: string
}

/** Everything Map Studio gives a tool: the shared map context, and terrain painting and generating, which are its own. */
export interface MapStudioToolContext extends MapToolContext {
  /** The latest space worked on, for work that runs between renders. */
  current(): MapSpace
  /** Changes the space worked on without a new undo step (live strokes). */
  change(next: MapSpace): void
  /** Changes the space worked on as one undo step. */
  commit(next: MapSpace): void
  /** Starts an undo step for changes that follow. */
  pushUndo(): void
  /**
   * Edits a tile layer's `tiles` (`tileNumber`), with `edit` giving the layer as edited for each batch. One undo step
   * unless `live` (a stroke in progress); large edits run over several frames. `reach` is how many tiles past `tiles`
   * the edit reads and writes: the chunks it covers are loaded first. Settles once every batch is made.
   */
  editTiles(layerId: string, tiles: number[], edit: (layer: TileLayerData, batch: number[]) => TileLayerData, live?: boolean, reach?: number): Promise<void>
  activeTileLayer: TileLayerData | null
  activeTileset: Tileset | null
  terrain: TerrainCatalog
  /** The game's collision types, which the Collision tool paints. */
  collisionTypes: readonly CollisionTypeDef[]
  openGenerator(): void
  /** Adds a tile layer to paint on and makes it the active one. */
  addTileLayer(): void
  /** Opens the map's tilesets, to add one. */
  openTilesets(): void
  /** Makes a tileset the active one (tools follow through `tilesetPicked`). */
  pickTileset(id: string): void
}

/** A Map Studio tool: terrain painting and generating, which only Map Studio has. */
export abstract class MapStudioTool<Opts extends object = Record<string, never>> extends MapTool<Opts, MapStudioToolContext> {
  readonly domain: string = MAP_STUDIO_DOMAIN
}
