import type { MapGraph } from '@shared/mapGraphs'
import type { Tileset } from '@shared/maps'
import { MAP_STUDIO_DOMAIN, MapTool, type MapToolContext } from './MapTool'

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

/** Map Studio's tool context (tile/collision painting is now shared on `MapToolContext` across both Map & World Studios). */
export type MapStudioToolContext = MapToolContext

/** Base class for any blueprint-only Map Studio tool (`domain = 'map-blueprint'`). */
export abstract class MapStudioTool<Opts extends object = Record<string, never>> extends MapTool<Opts, MapStudioToolContext> {
  readonly domain: string = MAP_STUDIO_DOMAIN
}
