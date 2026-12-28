import type { MapData } from '../maps'
import type { StoredMapRef } from './mapRef'
import type { GridArea } from '../graphTypes'
import type { MadeWindow } from './storedMap'

/**
 * A stored map a reference names now, without its chunks (its outline keeps every graph, and each made map's outline:
 * its grids are read with `readMade`), and a key naming that map (so a map is never made from itself).
 */
export interface FoundMap {
  data: MapData | null
  key: string
}

/**
 * What map nodes need from the app running them: the Seven window and the engine each set one, so map graphs
 * run in both (the Map Editor, Logic Boards and Storyboards).
 */
export interface PicturePixels {
  width: number
  height: number
  data: Uint8ClampedArray
}

export interface MapGenHost {
  findMap(ref: StoredMapRef): Promise<FoundMap>
  /**
   * What the generator made for the complete map `layer` in the map a reference names, over `area` (cells of that complete
   * map): only the chunks the area reaches are read, from a chunk's corner (`readMadeWindow`). Null when there is none or
   * the area misses it.
   */
  readMade(ref: StoredMapRef, layer: string, area: GridArea): Promise<MadeWindow | null>
  /** Goes up whenever a map, World or save changes: nodes reading stored maps rerun then. */
  version(): number
  /** A picture's RGBA pixels at `size` (its own pixel size when null), tiled `repeat` times; absent where pictures can't be read. */
  readPixels?(asset: string, size: { width: number; height: number } | null, repeat: number): Promise<PicturePixels | null>
}

let current: MapGenHost | null = null

export const setMapGenHost = (host: MapGenHost) => {
  current = host
}

export const mapGenHost = (): MapGenHost | null => current
