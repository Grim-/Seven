import { areaTerrain, type ChunkRead } from '@shared/game/mapTerrain'
import { pieceNames } from '@shared/game/core/registry'
import { COLLISION_CHUNK } from '@shared/mapLayers/chunk'
import type { TileArea } from '@shared/mapLayers/collision'
import { mapObjects, type MapData } from '@shared/maps'
import { mapSpace, mapSpaces } from '@shared/mapLayers/completeMap'
import { notFound } from '@shared/errors'
import { maps } from './store'
import { terrainSource } from './terrainSource'
import { worlds } from '../worlds/store'

/** The most tiles an area may hold to be given tile by tile: one chunk's worth. */
const MOST_TILES = COLLISION_CHUNK * COLLISION_CHUNK

/** One letter per terrain type in a tile grid; '.' is none. */
const LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'

export class MapAreaError extends Error {}

/** A stored map to read an area of: its outline, and its chunks read on asking. */
interface AreaSource {
  map: MapData
  read: ChunkRead
}

/** A map (`map`), or a world's copy of it (`world`), as chunks read on asking. */
function areaSource(map: string, world: string | null): AreaSource {
  if (world) {
    const outline = worlds.mapOutline(world, map)
    if (!outline) throw notFound(new MapAreaError(`World ${world} has no map ${map}.`))
    return { map: outline.use.instance, read: { keys: (layer) => outline.layers[layer]?.chunks ?? [], read: (want) => worlds.mapChunks(world, map, want) } }
  }
  const outline = maps.outline(map)
  if (!outline) throw notFound(new MapAreaError(`There is no map ${map}.`))
  return { map: outline.map, read: { keys: (layer) => outline.layers[layer]?.chunks ?? [], read: (want) => maps.chunks(map, want) } }
}

/**
 * What is on an area of a stored map, for an agent: its terrain's share of the area, the objects on it, and, over an area
 * of at most one chunk, its terrain tile by tile. Only the chunks the area reaches are read.
 */
export function readMapArea(map: string, world: string | null, named: string | null, area: TileArea): string {
  const source = areaSource(map, world)
  const spaces = mapSpaces(source.map)
  // A map with one map layer needs none named.
  const layer = named ?? (spaces.length === 1 ? spaces[0].id : null)
  const listed = spaces.map((l) => `${l.id} (${l.name})`).join(', ')
  if (!layer) throw new MapAreaError(`${source.map.name} has ${spaces.length ? `more than one map layer: name one of ${listed}` : 'no map layer'}.`)
  if (!spaces.some((l) => l.id === layer)) throw notFound(new MapAreaError(`${source.map.name} has no map layer ${layer}${spaces.length ? `; its map layers are ${listed}` : ''}.`))
  const space = mapSpace(source.map, layer)
  const { tile } = space
  const tiles = area.columns * area.rows <= MOST_TILES
  const terrain = areaTerrain(space, terrainSource(), source.read, area, tiles)
  if (!terrain) return `${space.name} has no tiles at ${area.column},${area.row} of map layer ${layer}.`
  const at = terrain.area
  const objects = mapObjects(space.layers).flatMap((o) => {
    const column = Math.floor(o.offset.x / Math.max(1, tile.w))
    const row = Math.floor(o.offset.y / Math.max(1, tile.h))
    const inside = column >= at.column && column < at.column + at.columns && row >= at.row && row < at.row + at.rows
    return inside ? [`- ${o.name} at ${column},${row}${o.comps?.length ? ` (${pieceNames(o.comps)})` : ''}`] : []
  })
  const lines = [
    `# ${space.name}, map layer ${layer}: tiles ${at.column},${at.row} to ${at.column + at.columns - 1},${at.row + at.rows - 1}`,
    `Terrain: ${terrain.shares.map((s) => `${s.group || 'none'} ${s.percent}%`).join(', ')}.`,
    objects.length ? `Objects:\n${objects.join('\n')}` : 'No objects.'
  ]
  if (terrain.rows) {
    if (terrain.types.length > LETTERS.length + 1) throw new MapAreaError(`This area has ${terrain.types.length - 1} terrain types; ask for a smaller one.`)
    const letter = (type: number) => (type ? LETTERS[type - 1] : '.')
    const legend = terrain.types.slice(1).map((id, i) => `${LETTERS[i]}=${id}`)
    lines.push(`Tiles (${['.=none', ...legend].join(' ')}):\n${terrain.rows.map((row) => row.map(letter).join('')).join('\n')}`)
  } else lines.push(`Ask for at most ${MOST_TILES} tiles to see them one by one.`)
  return lines.join('\n\n')
}
