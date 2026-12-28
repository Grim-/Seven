import { bakeInBatches } from '@shared/mapBake'
import { terrainSource } from './terrainSource'
import path from 'node:path'
import { changeLayer, type MapData, type MapLayer, type TileLayerData } from '@shared/maps'
import type { MapSubdivision } from '@shared/game/geography'
import { completeMapHolding, withMapCells } from '@shared/mapLayers/completeMap'
import { outlineEdit } from '@shared/mapLayers'
import type { WorkHandle } from '@shared/work/types'
import { data } from '../data/hub'
import { engineWork } from '../util/work'
import { maps } from './store'
import { wholeMapRead, type ChunkParts } from './chunkFiles'
import { readerFor, type MapContent } from './mapReaders'
import { bakeOutline, storedBakeHost } from './bakeHost'
import { engineBakeBatch } from './bakeBatch'
import type { TileBands } from './tileBands'
import './tiled'

/** A file's map as one complete map: everything it holds inside one map layer, covering what the file's map covers. */
function asCompleteMap(name: string, content: MapContent): Pick<MapData, 'tile' | 'tilesets' | 'layers'> {
  const { area, ...rest } = content
  return { ...rest, layers: [completeMapHolding(name, area, content.layers)] }
}

/**
 * Every tile layer's tiles of a file's map, read a band at a time and handed to `write` a batch of `batch` chunks at a
 * time: never more than a band and a batch are held.
 */
async function writeTiles(tiles: Record<string, TileBands>, batch: number, write: (parts: ChunkParts, count: number) => void): Promise<void> {
  let parts: ChunkParts = {}
  let count = 0
  const flush = () => {
    if (count) write(parts, count)
    parts = {}
    count = 0
  }
  for (const [layer, bands] of Object.entries(tiles)) {
    await bands((key, part) => {
      ;(parts[layer] ??= {})[key] = part
      if (++count >= batch) flush()
    })
  }
  flush()
}

/**
 * A file's map with all its tiles put in, for reviewing the cells it would get before it is imported: the review shows
 * every cell at once, so this map is held whole.
 */
export async function previewImport(file: string, map: MapData): Promise<MapData> {
  const { content, tiles } = readerFor(file).read(file, () => '')
  const filled: Record<string, Record<string, readonly number[]>> = {}
  for (const [layer, bands] of Object.entries(tiles)) await bands((key, part) => ((filled[layer] ??= {})[key] = part))
  let layers: MapLayer[] = content.layers
  for (const [id, chunks] of Object.entries(filled)) layers = changeLayer(layers, id, (l) => ({ ...(l as TileLayerData), chunks }) as MapLayer)
  return { ...map, ...asCompleteMap(map.name, { ...content, layers }) }
}

/**
 * Reads an outside map file into a new map, or over an existing one, as one complete map, and bakes what the file
 * doesn't bring from its tiles. Over an existing map, the cells reviewed for it are kept as they were reviewed. The map
 * is written as its outline first (replacing every chunk it had), then its tiles a bake batch of chunks at a time as
 * they are read from the file, then baked a batch at a time: it is never held whole.
 */
export async function importMap(file: string, into: string | null, subdivision?: MapSubdivision): Promise<MapData> {
  // Over an existing map, only its outline is read: the file brings every layer anew.
  const existing = into ? (maps.outline(into)?.map ?? null) : null
  const name = existing?.name ?? path.basename(file, path.extname(file))
  const folder = data.pages.makeFolders(`maps/${name}`)
  const store = (source: string) => {
    const added = data.assets.register(source, { tool: null, sessionId: null, original: source })
    return (folder ? data.assets.move(added.id, folder) : added).id
  }
  const { content: read, tiles } = readerFor(file).read(file, store)
  const content = asCompleteMap(name, read)
  const base = { ...(existing ?? maps.create(name)), ...content }
  const reviewed = Boolean(existing && subdivision)
  maps.replaceWith(base.id, wholeMapRead(reviewed ? withMapCells(base, content.layers[0].id, subdivision) : base))
  const batch = engineBakeBatch()
  await engineWork.run({ label: `Importing ${name}`, area: 'maps', unit: 'chunks', subject: base.id, made: { kind: 'map', id: base.id }, kept: true, cancellable: false }, async (work: WorkHandle) => {
    work.phase('Tiles')
    await writeTiles(tiles, batch, (parts, count) => {
      const outline = maps.outline(base.id)!
      maps.saveParts({ ...outlineEdit(outline, outline.map), parts })
      work.step(count)
    })
    work.phase('Baking')
    const stored = maps.read(base.id)!
    const state = { input: null, terrain: terrainSource(), map: bakeOutline(stored), layerId: null, only: null, fresh: false }
    await bakeInBatches(state, reviewed ? ['tiles', 'cells'] : ['tiles'], storedBakeHost(stored, (edit) => maps.saveParts(edit)), batch, work)
  })
  return maps.outline(base.id)!.map
}
