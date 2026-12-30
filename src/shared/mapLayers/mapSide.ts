import { COLLISION_CHUNK } from './chunk'

/** A new, empty map's side, in tiles (one chunk): somewhere to start, which grows with what is put on it. */
export const NEW_MAP_SIDE = COLLISION_CHUNK

/** The smallest and largest side, in tiles, a map or recipe size control offers; nothing about how a map is kept or made limits it. */
export const MAP_SIDE_MIN = 16
export const MAP_SIDE_MAX = 4096

/** A side in whole tiles a size control can offer. */
export const fitMapSide = (tiles: number): number => Math.max(MAP_SIDE_MIN, Math.min(MAP_SIDE_MAX, Math.round(tiles)))
