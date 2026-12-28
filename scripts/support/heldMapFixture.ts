import type { MapData, MapLayerData, TileLayerData, Tileset } from '../../src/shared/maps'
import { chunkedTiles } from '../../src/shared/mapLayers/tileGrid'
import { COLLISION_CHUNK } from '../../src/shared/mapLayers/chunk'
import './viteGlob'

const { HeldMap, findMapLayerType } = await import('../../src/shared/mapLayers')
const { ANY_ZOOM } = await import('../../src/shared/maps')

export const COLUMNS = 6 * COLLISION_CHUNK
export const ROWS = 4 * COLLISION_CHUNK
/** The column of the wall, and the one row it is open at. */
export const WALL = 3 * COLLISION_CHUNK
export const GAP = ROWS - 8
const tileset: Tileset = { id: 'ts', name: 'Ground', image: 'g.png', first: 1, tile: { w: 16, h: 16 }, columns: 2, count: 2, margin: 0, spacing: 0, collision: { 1: 'never' } }
const base = { visible: true, opacity: 1, offset: { x: 0, y: 0 }, zoom: ANY_ZOOM }

/** Open ground, 6 × 4 chunks, with a wall down column `WALL`, open only at row `GAP`. */
export function walled(): MapData {
  const tiles = Array.from({ length: COLUMNS * ROWS }, (_, i) => (i % COLUMNS === WALL && Math.floor(i / COLUMNS) !== GAP ? 2 : 1))
  const ground: TileLayerData = { ...base, id: 'ground', name: 'Ground', kind: 'tiles', chunks: chunkedTiles(COLUMNS, ROWS, tiles) }
  const layer: MapLayerData = { ...base, id: 'land', name: 'Land', kind: 'map', area: { column: 0, row: 0, columns: COLUMNS, rows: ROWS }, layers: [ground], collision: { types: [], chunks: {} } }
  return { id: 'm', name: 'M', tile: { w: 16, h: 16 }, tilesets: [tileset], layers: [layer], updatedAt: 0 }
}

/** The map as its store keeps it: an outline, and each layer's chunks to be fetched (`asked` lists each one read). */
export function stored(map: MapData) {
  const parts: Record<string, Record<string, unknown>> = {}
  const outline = (layer: MapLayerData | TileLayerData): MapLayerData | TileLayerData => {
    const { kept, chunks } = findMapLayerType(layer.kind)!.stored!.split(layer as unknown as Record<string, unknown>)
    parts[layer.id] = chunks
    const own = kept as unknown as MapLayerData | TileLayerData
    return own.kind === 'tiles' ? { ...own, chunks: {} } : { ...own, layers: (own as MapLayerData).layers.map((l) => outline(l as TileLayerData)) }
  }
  const layers = map.layers.map((l) => outline(l as MapLayerData))
  const asked: string[] = []
  const held = new HeldMap({ ...map, layers }, Object.fromEntries(Object.entries(parts).map(([id, chunks]) => [id, { chunks: Object.keys(chunks), versions: Object.fromEntries(Object.keys(chunks).map((k) => [k, '1'])) }])), async (want) => {
    for (const [id, keys] of Object.entries(want)) for (const key of keys) asked.push(`${id}|${key}`)
    return Object.fromEntries(Object.entries(want).map(([id, keys]) => [id, Object.fromEntries(keys.map((k) => [k, parts[id][k]]))]))
  })
  return { held, outline: { ...map, layers }, asked, parts }
}
