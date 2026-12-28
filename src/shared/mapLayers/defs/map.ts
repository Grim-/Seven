import { readSubdivision } from '../../game/geography'
import { areaBounds, checkArea } from '../area'
import { COLLISION_CHUNK, isChunkKey } from '../chunk'
import type { TileArea } from '../collision'
import { cleanLayers, cleanSpaceThings, num, obj, str, type CollisionPaint, type MapLandmark, type MapLayerData } from '../../maps'
import { mapLayerType, registerMapLayerType, trimmedLayers } from '../registry'
import { completeMapChunks } from '../storedChunks'
import { trimmedChunks } from '../tileGrid'
import { cleanStoredMade, streamedJoinedMade } from '../../mapGen/storedMap'
import { streamedObject } from '../../jsonStream'

/** A complete map's made map, as cleaned (see `cleanStoredMade`). */
function madeOf(raw: unknown): { made?: MapLayerData['made'] } {
  const made = cleanStoredMade(raw)
  return made ? { made } : {}
}

function cleanCollisionPaint(raw: unknown): CollisionPaint {
  const v = obj(raw)
  const types = Array.isArray(v.types) ? v.types.map((t) => str(t).trim()) : []
  const chunks: Record<string, number[]> = {}
  for (const [key, cells] of Object.entries(obj(v.chunks))) {
    const values = cleanPaintChunk(key, cells, types.length)
    if (values) chunks[key] = values
  }
  return { types, chunks }
}

/** One chunk of painted collision, each cell a type number (1 to `types`, or 0); undefined when it paints nothing or isn't a chunk. */
function cleanPaintChunk(key: string, cells: unknown, types: number): number[] | undefined {
  if (!isChunkKey(key) || !Array.isArray(cells)) return undefined
  const values = Array.from({ length: COLLISION_CHUNK * COLLISION_CHUNK }, (_, i) => {
    const n = Math.round(num(cells[i], 0))
    return n >= 1 && n <= types ? n : 0
  })
  return values.some(Boolean) ? values : undefined
}

/** A complete map's chunk part, refused unless it is one (as joining refuses it). */
function mapPart(key: string, part: unknown): Record<string, unknown> {
  if (!part || typeof part !== 'object' || Array.isArray(part)) throw new Error(`Invalid map chunk ${key}`)
  return part as Record<string, unknown>
}

/** Whether a chunk part holds at least one cell. */
const holdsCells = (part: unknown) => {
  const cells = part && typeof part === 'object' ? (part as { cells?: { cells?: unknown } }).cells?.cells : undefined
  return Array.isArray(cells) && cells.length > 0
}

/** A stored map layer's area; refused when it has none (a map kept by columns and rows, as an earlier Seven made them) or it isn't sound. */
function cleanArea(raw: unknown, name: string): TileArea {
  const v = obj(raw)
  if (typeof v.columns !== 'number') throw new Error(`${name} was made by an earlier Seven, before maps could grow, and can't be read.`)
  const area = { column: num(v.column, 0), row: num(v.row, 0), columns: v.columns, rows: num(v.rows, 0) }
  checkArea(area, name)
  return area
}

registerMapLayerType<MapLayerData>({
  kind: 'map',
  ground: true,
  collision: (layer) => layer,
  stored: completeMapChunks,
  streamedJoin: {
    // Cells need at least one cell to be sound: the first chunk holding one stands in for them all.
    standIn: (kept, keys, part) => (kept.cells === undefined ? null : (keys.find((key) => holdsCells(part(key))) ?? null)),
    fields: [
      {
        path: ['collision', 'chunks'],
        streamed: (_kept, cleaned, keys, part) => {
          const types = (cleaned as unknown as MapLayerData).collision.types.length
          return streamedObject(keys, (key) => cleanPaintChunk(key, mapPart(key, part(key)).collision, types))
        }
      },
      { path: ['cells', 'chunks'], streamed: (_kept, _cleaned, keys, part) => streamedObject(keys, (key) => mapPart(key, part(key)).cells) },
      { path: ['made'], streamed: (kept, _cleaned, keys, part, most) => streamedJoinedMade(kept.made, keys, (key) => mapPart(key, part(key)).made, most) }
    ]
  },
  clean: (v, base) => ({
    ...base,
    kind: 'map',
    area: cleanArea(v.area, base.name),
    layers: cleanLayers(v.layers),
    collision: cleanCollisionPaint(v.collision),
    ...(v.cells === undefined ? {} : { cells: readSubdivision(v.cells) }),
    ...cleanLandmarks(v.landmarks),
    ...madeOf(v.made),
    ...cleanSpaceThings(v)
  }),
  bounds: (layer, map) => areaBounds(layer.area, map.tile),
  pictures: (layer) => [...(layer.farPicture ? [layer.farPicture.image] : []), ...layer.layers.flatMap((child) => mapLayerType(child).pictures(child))],
  trimmed: (layer, keep) => ({
    ...layer,
    layers: trimmedLayers(layer.layers, keep),
    collision: { types: layer.collision.types, chunks: trimmedChunks(layer.collision.chunks, keep) },
    ...(layer.cells ? { cells: { ...layer.cells, chunks: Object.fromEntries(Object.entries(layer.cells.chunks).filter(([key]) => keep.any(key))) } } : {}),
    ...(layer.landmarks ? { landmarks: layer.landmarks.filter((l) => keep.tile(l.column, l.row)) } : {})
  })
})

function cleanLandmarks(raw: unknown): Pick<MapLayerData, 'landmarks'> {
  if (!Array.isArray(raw)) return {}
  const landmarks: MapLandmark[] = raw.flatMap((item) => {
    const v = obj(item)
    const id = str(v.id).trim()
    if (!id) return []
    return [{ id, name: str(v.name, id), column: Math.round(num(v.column, 0)), row: Math.round(num(v.row, 0)) }]
  })
  return { landmarks }
}
