import { generateSubdivision, sameTerrain } from '@shared/game/subdivision'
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

export class MapError extends Error {}

export function validateMapContent(clean: MapData, stored: MapData | null): void {
  if (!stored && !clean.subdivision) clean.subdivision = generateSubdivision(clean)
  if (stored) {
    const changed = JSON.stringify(stored.subdivision) !== JSON.stringify(clean.subdivision)
    if (changed || !sameTerrain(stored, clean)) {
      const grid = clean.subdivision
      if (!grid || JSON.stringify(grid) !== JSON.stringify(generateSubdivision(clean, grid.parameters.spacing))) {
        throw new MapError('Preview and apply cells for the current terrain before saving.')
      }
    }
  }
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
  private file(id: string): string {
    if (!/^[a-z0-9_-]+$/.test(id)) throw notFound(new MapError(`There is no map "${id}"`))
    return path.join(ROOT, `${id}.json`)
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

  get(id: string): MapData | null {
    const file = this.file(id)
    return fs.existsSync(file) ? cleanMap(readJson(file, {}), id) : null
  }

  create(name: string, init: Partial<Omit<MapData, 'id' | 'name' | 'updatedAt'>> = {}): MapData {
    let id = slug(name)
    for (let n = 2; this.get(id); n++) id = `${slug(name)}_${n}`
    const map = validateMapWrite('Cannot create map ' + id, () => cleanMap({ ...init, name: name.trim() || id }, id))
    return this.save(map)
  }

  save(map: MapData): MapData {
    const clean = validateMapWrite('Cannot save map ' + map.id, () => {
      const clean = cleanMap({ ...map, updatedAt: Date.now() }, map.id)
      const stored = this.get(map.id)
      validateMapContent(clean, stored)
      this.emit('beforeSave', clean, stored)
      return clean
    })
    fs.mkdirSync(ROOT, { recursive: true })
    writeJson(this.file(map.id), clean)
    this.emit('changed', map.id)
    return clean
  }

  remove(id: string): boolean {
    const file = this.file(id)
    if (!fs.existsSync(file)) return false
    validateMapWrite('Cannot remove map ' + id, () => this.emit('beforeRemove', id))
    removePath(file)
    this.emit('changed', id)
    return true
  }

  /** Swaps every attached tileset referencing `oldImageId` across all saved blueprint maps, preserving each map's GID `first` offset. */
  swapTileset(oldImageId: string, replacement: Omit<Tileset, 'id' | 'first'>): { updatedMaps: number } {
    if (!oldImageId) return { updatedMaps: 0 }
    let updatedMaps = 0
    for (const meta of this.list()) {
      const existing = this.get(meta.id)
      if (!existing || !existing.tilesets.some((t) => t.image === oldImageId)) continue
      const nextTilesets = existing.tilesets.map((t) =>
        t.image === oldImageId ? { ...replacement, id: t.id, first: t.first } : t
      )
      this.save({ ...existing, tilesets: nextTilesets })
      updatedMaps++
    }
    return { updatedMaps }
  }
}

export const maps = new MapStore()
