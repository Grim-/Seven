import type { MapData } from '../maps'
import type { MapRef } from './mapRef'

/** A stored map a reference names now, and a key naming that map (so a map is never made from itself). */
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
  findMap(ref: MapRef): Promise<FoundMap>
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
