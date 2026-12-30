import { validateMapWrite } from './validation'
import { noteFailure } from '../util/report'
import { isVaultLocked } from '@shared/sealed'
import { notFound } from '@shared/errors'
import fs from 'node:fs'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import { childLayers, cleanMap, mapMeta, type MapLayer, type MapData, type MapMeta, type Tileset } from '@shared/maps'
import { dataRoot } from '../util/paths'
import { readJson, removePath, writeJson } from '../util/fs'
import { checkedCells, checkedParts, checkedWant, mapEdits, readChunkParts, readOutline, removeChunks, storedMapRead, wholeMapRead, writeChunkParts, type ChunkedMapRead } from './chunkFiles'
import { outlineEdit, type MapEdit, type MapOutline, type SavedChunkPictures } from '@shared/mapLayers'
import { notFlat } from './flatMap'
import { keepOverview, MapOverviews, OVERVIEW_FOLDER, redrawOverview } from './overviews'
import { mapSpaces } from '@shared/mapLayers/completeMap'
import { engineBakeBatch } from './bakeBatch'

export class MapError extends Error {}

export function validateMapContent(clean: MapData): void {
  const ids = new Set<string>()
  const check = (layers: MapLayer[]): void => {
    for (const layer of layers) {
      if (ids.has(layer.id)) throw new MapError('Duplicate layer ID ' + layer.id + ' on ' + clean.id)
      ids.add(layer.id)
      const children = childLayers(layer)
      if (children) check(children)
    }
  }
  check(clean.layers)
}

const ROOT = path.join(dataRoot, 'maps')

function slug(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '_')
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 40) || 'map'
  )
}

class MapStore extends EventEmitter {
  /** The file a map is kept in (for backups). */
  file(id: string): string {
    if (!/^[a-z0-9_-]+$/.test(id)) throw notFound(new MapError(`There is no map "${id}"`))
    return path.join(ROOT, `${id}.json`)
  }

  /** The folder a map keeps its chunks in, one file per chunk of each complete map. */
  chunkDir(id: string): string {
    return path.join(path.dirname(this.file(id)), id)
  }

  /** A map's overview, kept beside its chunks. */
  overviews(id: string): MapOverviews {
    return new MapOverviews(this.chunkDir(id) + OVERVIEW_FOLDER)
  }

  list(): MapMeta[] {
    if (!fs.existsSync(ROOT)) return []
    return fs
      .readdirSync(ROOT)
      .filter((f) => f.endsWith('.json'))
      .flatMap(f => {
        const id = f.slice(0, -5)
        try {
          const entry = this.meta(id)
          return entry ? [entry] : []
        } catch (err) {
          if (isVaultLocked(err)) throw err
          noteFailure(err, 'maps', 'Could not read blueprint metadata for ' + id)
          return []
        }
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  }

  meta(id: string): MapMeta | null {
    const file = this.file(id)
    return fs.existsSync(file) ? mapMeta(readJson(file, {}), id) : null
  }

  /** A map read a chunk at a time (its outline now, each chunk when asked for); null when there is no such map. */
  read(id: string): ChunkedMapRead | null {
    const file = this.file(id)
    return fs.existsSync(file) ? storedMapRead(notFlat(readJson(file, {}), id), this.chunkDir(id), id) : null
  }

  /** Copies a map's own file and its chunk files, as they are (none is read), to `file` and `dir`, as map `as`. */
  copyFiles(id: string, file: string, dir: string, as: Record<string, unknown> = {}): void {
    const own = this.file(id)
    if (!fs.existsSync(own)) throw notFound(new MapError(`There is no map "${id}"`))
    removeChunks(dir)
    removePath(dir + OVERVIEW_FOLDER)
    if (fs.existsSync(this.chunkDir(id))) fs.cpSync(this.chunkDir(id), dir, { recursive: true })
    // Its overview goes with it, beside the chunks.
    if (fs.existsSync(this.chunkDir(id) + OVERVIEW_FOLDER)) fs.cpSync(this.chunkDir(id) + OVERVIEW_FOLDER, dir + OVERVIEW_FOLDER, { recursive: true })
    writeJson(file, { ...readJson<Record<string, unknown>>(own, {}), ...as })
  }

  /** An id for a new map named `name` that no map has. */
  private freeId(name: string): string {
    let id = slug(name)
    for (let n = 2; fs.existsSync(this.file(id)); n++) id = `${slug(name)}_${n}`
    return id
  }

  /** Makes a map from `init` (written a chunk per file, as any save) and returns its outline. */
  create(name: string, init: Partial<Omit<MapData, 'id' | 'name' | 'updatedAt'>> = {}): MapData {
    const id = this.freeId(name)
    const map = validateMapWrite('Cannot create map ' + id, () => cleanMap({ ...init, name: name.trim() || id }, id))
    return this.writeRead(id, wholeMapRead(map))
  }

  /** Makes a map from one read a chunk at a time, named `name`, and returns its outline; it is written a bake batch of chunks at a time, never held whole. */
  createFrom(name: string, read: ChunkedMapRead): MapData {
    const id = this.freeId(name)
    return this.writeRead(id, { ...read, outline: { ...read.outline, name: name.trim() || id } })
  }

  /** Replaces a map with one read a chunk at a time and returns its outline: the chunks it had that the new one hasn't go. */
  replaceWith(id: string, read: ChunkedMapRead): MapData {
    if (!fs.existsSync(this.file(id))) throw notFound(new MapError(`There is no map "${id}"`))
    return this.writeRead(id, read)
  }

  /**
   * Writes map `id` anew from a map read a chunk at a time: its own file, then its chunks a bake batch at a time (each
   * checked against its layer before it is written), so it is never held whole; the chunks it had that the new map
   * hasn't go, and its overview is drawn again.
   */
  private writeRead(id: string, read: ChunkedMapRead): MapData {
    const clean = validateMapWrite('Cannot save map ' + id, () => {
      const clean = cleanMap({ ...read.outline, id, updatedAt: Date.now() }, id)
      validateMapContent(clean)
      fs.mkdirSync(ROOT, { recursive: true })
      let first = true
      for (const edit of mapEdits({ ...read, outline: clean }, engineBakeBatch())) {
        const stored = first ? {} : readJson<unknown>(this.file(id), {})
        writeJson(this.file(id), writeChunkParts(stored, clean, checkedCells(edit.cells), checkedParts(edit.parts), this.chunkDir(id)))
        first = false
      }
      redrawOverview(this.overviews(id), this.read(id)!)
      return clean
    })
    this.emit('changed', id)
    return clean
  }

  /** A copy of a map under a new name: its own file with the new id and name, and its chunk files copied as they are (none is read). */
  duplicate(id: string, name: string): MapData {
    const file = this.file(id)
    if (!fs.existsSync(file)) throw notFound(new MapError(`There is no map "${id}"`))
    const copy = this.freeId(name)
    const stored = readJson<Record<string, unknown>>(file, {})
    const outline = validateMapWrite('Cannot copy map ' + id, () => cleanMap(readOutline({ ...stored, id: copy, name: name.trim() || copy }, this.chunkDir(id), false).map, copy))
    fs.mkdirSync(ROOT, { recursive: true })
    this.copyFiles(id, this.file(copy), this.chunkDir(copy), { id: copy, name: outline.name, updatedAt: Date.now() })
    this.emit('changed', copy)
    return outline
  }

  /** A map without its chunks, to be read a chunk at a time (`chunks`); null when there is no such map. */
  outline(id: string): MapOutline | null {
    const file = this.file(id)
    if (!fs.existsSync(file)) return null
    const read = readOutline(notFlat(readJson(file, {}), id), this.chunkDir(id), true)
    return { map: cleanMap(read.map, id), layers: read.layers, version: read.version, overview: this.overviews(id).ready }
  }

  /** Some chunks of a map, per layer id by chunk key (chunks it doesn't have are left out). */
  chunks(id: string, want: Record<string, string[]>): Record<string, Record<string, unknown>> {
    const file = this.file(id)
    if (!fs.existsSync(file)) throw notFound(new MapError(`There is no map "${id}"`))
    return readChunkParts(readJson(file, {}), this.chunkDir(id), checkedWant(want))
  }

  /** Some of a map's chunks as they are drawn at middle zoom, per tile layer by chunk key (see `ChunkPictureFiles.read`). */
  chunkPictures(id: string, want: Record<string, string[]>): SavedChunkPictures {
    const read = this.read(id)
    if (!read) throw notFound(new MapError(`There is no map "${id}"`))
    return this.overviews(id).chunkPictures.read(read, this.chunkDir(id), checkedWant(want))
  }

  /** Pictures of one level of one map layer's overview, by key (see `MapOverviews.read`). */
  overview(id: string, layer: string, level: number, keys: readonly string[]): Record<string, string | null> {
    const outline = this.outline(id)
    if (!outline) throw notFound(new MapError(`There is no map "${id}"`))
    if (!mapSpaces(outline.map).some((l) => l.id === layer)) throw notFound(new MapError(`${outline.map.name} has no map layer "${layer}"`))
    return this.overviews(id).read(layer, level, keys)
  }

  /** Saves an edit to a map held a chunk at a time: its outline, its cells and only the chunks the edit changed (see `writeChunkParts`). */
  saveParts(edit: MapEdit): MapData {
    const id = edit.map.id
    const file = this.file(id)
    if (!fs.existsSync(file)) throw notFound(new MapError(`There is no map "${id}"`))
    const clean = validateMapWrite('Cannot save map ' + id, () => {
      const clean = cleanMap({ ...edit.map, updatedAt: Date.now() }, id)
      validateMapContent(clean)
      const before = this.read(id)
      const parts = checkedParts(edit.parts)
      writeJson(file, writeChunkParts(readJson(file, {}), clean, checkedCells(edit.cells), parts, this.chunkDir(id)))
      keepOverview(this.overviews(id), before, this.read(id)!, parts)
      return clean
    })
    this.emit('changed', id)
    return clean
  }

  remove(id: string): boolean {
    const file = this.file(id)
    if (!fs.existsSync(file)) return false
    validateMapWrite('Cannot remove map ' + id, () => this.emit('beforeRemove', id))
    removePath(file)
    removeChunks(this.chunkDir(id))
    this.overviews(id).clear()
    this.emit('changed', id)
    return true
  }

  /** Swaps every attached tileset referencing `oldImageId` across all saved blueprint maps, preserving each map's GID `first` offset. */
  swapTileset(oldImageId: string, replacement: Omit<Tileset, 'id' | 'first'>): { updatedMaps: number } {
    if (!oldImageId) return { updatedMaps: 0 }
    let updatedMaps = 0
    // Tilesets are in each map's outline: no chunk is read or written.
    for (const meta of this.list()) {
      const outline = this.outline(meta.id)
      if (!outline || !outline.map.tilesets.some((t) => t.image === oldImageId)) continue
      const tilesets = outline.map.tilesets.map((t) => (t.image === oldImageId ? { ...replacement, id: t.id, first: t.first } : t))
      this.saveParts(outlineEdit(outline, { ...outline.map, tilesets }))
      updatedMaps++
    }
    return { updatedMaps }
  }
}

export const maps = new MapStore()
