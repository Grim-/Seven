import { cleanWorldPulseConfig, type WorldPulseConfig } from '@shared/game/worldPulse'
import { sameTerrainChunked, type CellPreview } from '@shared/game/subdivision'
import { mapBounds, type MapLayerData } from '@shared/maps'
import { bakeCells } from '@shared/mapBake'
import { MapCells } from '@shared/game/cells/MapCells'
import { collisionLayersIn } from '@shared/mapLayers'
import { mapSpace, mapSpaces, withMapCells } from '@shared/mapLayers/completeMap'
import { terrainSource } from '../maps/terrainSource'
import { carryOwners, type CellChange } from '@shared/game/cellEdits'
import { cellLosses, type CellLoss } from '@shared/game/cellLosses'
import { validateMapWrite } from '../maps/validation'
import { isVaultLocked } from '@shared/sealed'
import { notFound } from '@shared/errors'
import { noteFailure } from '../util/report'
import fs from 'node:fs'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import { CHANGES_KEY, PLACE_TYPE, PLACE_TYPE_KEY, REGION_TYPE, REGION_TYPE_KEY, STARTER_SCHEMA, cleanWorldLaunch, inspectSchema, normalEntity, placeName, worldId, type WorldChanges, type WorldEntity, type WorldLaunch, type WorldMeta, type WorldPost, type WorldSchema, type WorldType } from '@shared/world'
import { dataRoot } from '../util/paths'
import { readJson, removePath, writeJson } from '../util/fs'
import { exteriorPlace, readGeography, requireId } from '@shared/game/geography'
import { refreshEdits, refreshTemplate, templateHashes } from './mapTemplate'
import { validateGeography, validateMapGeography, type CellLookup } from './geography'
import { mapRows, type AtlasCreationRecord, readWorldMaps, attachedMapIds, cleanMap, cleanMapUses, cleanStand, type MapData, forgetMapThing, mapThingKey, PLACE_THING, REGION_THING, type JourneyEntry, type JourneyKind, type Standing, type WorldMapUse } from '@shared/maps'
import { doorMarks } from '@shared/game/doorMarks'
import { STARTER_FACTIONS } from '@shared/game/factions'
import { maps, validateMapContent } from '../maps/store'
import { checkChunkParts, checkedCells, checkedParts, checkedWant, chunkFolderName, mapEdits, readChunkParts, readOutline, removeChunks, storedMapRead, wholeMapRead, writeChunkParts, type ChunkedMapRead } from '../maps/chunkFiles'
import { keepOverview, MapOverviews, OVERVIEW_FOLDER, redrawOverview } from '../maps/overviews'
import { engineBakeBatch } from '../maps/bakeBatch'
import { outlineEdit, type MapEdit, type SavedChunkPictures, type WorldMapOutline } from '@shared/mapLayers'
import { chunkedCells, editCellChange, readCellIds, readCellLayer, readCells, takenOver } from '../maps/chunkCells'
import { chunkReadOf, makeCellsInBatches } from '../maps/makeCells'
import { engineWork } from '../util/work'
import { cleanWorldLayers, withMapOnLayer, worldLayerOf, type WorldLayerDef } from '@shared/worldLayers'
import { freeName } from '../library/packing'
import { currentActor } from '../timeline/actor'
import { timeline } from '../timeline/store'

export class WorldError extends Error {}

/** A map with what its objects lead to named as the world names it. */
export type MapLink = (map: MapData) => MapData

/** Throws unless a world's map row keeps its map in the map's own file, as every world now does (not inside the row). */
function inOwnFile(id: string, row: Record<string, unknown>): void {
  if (row.instance !== undefined) throw new WorldError(`${String(row.map)} in ${id} is still kept inside the world's map list. Run the World map files conversion first.`)
}

function storedAttachment(use: WorldMapUse, row?: Record<string, unknown>) {
  // Live standing belongs to the save. Retain the original World record on disk.
  const { links: _retiredLinks, ...prior } = row ?? {}
  return { ...prior, ...use, stand: prior.stand ?? {} }
}

export type WorldLayer = 'template' | 'play'

export interface PlayLayer {
  records(world: string, type: string): Record<string, Record<string, unknown> | null>
  setRecord(world: string, type: string, key: string, value: Record<string, unknown> | null): void
  stand(world: string, map: string): Record<string, Standing>
  setStand(world: string, map: string, stand: Record<string, Standing>): void
  journeys(world: string): Record<string, JourneyEntry[]>
  addJourney(world: string, sheet: string, entry: JourneyEntry): void
  board(world: string): WorldPost[]
  setBoard(world: string, list: WorldPost[]): void
}

const ROOT = path.join(dataRoot, 'worlds')

function slug(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '_')
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 40) || 'world'
  )
}

export const nowStamp = (): string => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')

class WorldStore extends EventEmitter {
  private dir(id: string): string {
    if (!/^[a-z0-9_-]+$/.test(id)) throw notFound(new WorldError(`There is no world "${id}"`))
    return path.join(ROOT, id)
  }

  private manifest(id: string): { name: string; updatedAt: number; player?: string | null; rules?: string; tags?: unknown; flags?: Record<string, string | number | boolean>; launch?: unknown; mainMap?: unknown; pulseConfig?: Partial<WorldPulseConfig>; knowledgeCues?: unknown } {
    return readJson(path.join(this.dir(id), 'manifest.json'), { name: id, updatedAt: 0 })
  }

  flags(id: string): Record<string, string | number | boolean> {
    const m = this.manifest(id)
    return m.flags && typeof m.flags === 'object' ? m.flags : {}
  }

  setFlag(id: string, key: string, value: string | number | boolean | null): Record<string, string | number | boolean> {
    const m = this.manifest(id)
    const current: Record<string, string | number | boolean> = { ...(m.flags ?? {}) }
    if (value === null) {
      delete current[key]
    } else {
      current[key] = value
    }
    writeJson(path.join(this.dir(id), 'manifest.json'), { ...m, flags: current, updatedAt: Date.now() })
    this.emit('changed', id)
    return current
  }

  setFlags(id: string, flags: Record<string, string | number | boolean>): Record<string, string | number | boolean> {
    const m = this.manifest(id)
    writeJson(path.join(this.dir(id), 'manifest.json'), { ...m, flags, updatedAt: Date.now() })
    this.emit('changed', id)
    return flags
  }

  setPlayer(id: string, sheet: string | null): WorldMeta {
    const m = this.manifest(id)
    writeJson(path.join(this.dir(id), 'manifest.json'), { ...m, player: sheet, updatedAt: Date.now() })
    this.emit('changed', id)
    return this.meta(id)
  }

  setTags(id: string, tags: string[]): WorldMeta {
    const m = this.manifest(id)
    const clean = [...new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))]
    writeJson(path.join(this.dir(id), 'manifest.json'), { ...m, tags: clean, updatedAt: Date.now() })
    this.emit('changed', id)
    return this.meta(id)
  }

  setKnowledgeCues(id: string, on: boolean): WorldMeta {
    const m = this.manifest(id)
    writeJson(path.join(this.dir(id), 'manifest.json'), { ...m, knowledgeCues: on, updatedAt: Date.now() })
    this.emit('changed', id)
    return this.meta(id)
  }

  setPulseConfig(id: string, pulseConfig: Partial<WorldPulseConfig> | null): WorldMeta {
    const m = this.manifest(id)
    const next = { ...m, updatedAt: Date.now() }
    if (pulseConfig && Object.keys(pulseConfig).length > 0) {
      next.pulseConfig = cleanWorldPulseConfig(pulseConfig)
    } else {
      delete next.pulseConfig
    }
    writeJson(path.join(this.dir(id), 'manifest.json'), next)
    this.emit('changed', id)
    return this.meta(id)
  }

  setLaunch(id: string, launch: Partial<WorldLaunch>): WorldMeta {
    const m = this.manifest(id)
    const next = cleanWorldLaunch({ ...cleanWorldLaunch(m.launch), ...launch })
    writeJson(path.join(this.dir(id), 'manifest.json'), { ...m, launch: next, updatedAt: Date.now() })
    this.emit('changed', id)
    return this.meta(id)
  }

  /**
   * The world's main map: the one used wherever none is named. The one picked, else the one new saves start on, else its
   * first; null only while the world has no map.
   */
  mainMap(id: string): string | null {
    const has = this.mapIds(id)
    const { mainMap, launch } = this.manifest(id)
    return [mainMap, cleanWorldLaunch(launch).startingMap].find((map): map is string => typeof map === 'string' && has.includes(map)) ?? has[0] ?? null
  }

  /** The main map to list the world with: a world whose map list cannot be read is still listed, without one, and every other world with it. */
  private listedMainMap(id: string): string | null {
    try {
      return this.mainMap(id)
    } catch (err) {
      noteFailure(err, 'worlds', `Could not read the maps of ${id}`)
      return null
    }
  }

  setMainMap(id: string, map: string): WorldMeta {
    if (!this.mapIds(id).includes(map)) throw notFound(new WorldError(`${id} has no map ${map}.`))
    writeJson(path.join(this.dir(id), 'manifest.json'), { ...this.manifest(id), mainMap: map, updatedAt: Date.now() })
    this.emit('changed', id)
    return this.meta(id)
  }

  /** Writes down which map is the main one after the world's maps changed, so it stays the main one whatever is added next. */
  private keepMainMap(id: string): void {
    const m = this.manifest(id)
    const mainMap = this.mainMap(id)
    if ((m.mainMap ?? null) !== mainMap) writeJson(path.join(this.dir(id), 'manifest.json'), { ...m, mainMap })
  }

  private touch(id: string): void {
    const m = this.manifest(id)
    writeJson(path.join(this.dir(id), 'manifest.json'), { ...m, updatedAt: Date.now() })
    this.emit('changed', id)
  }

  folder(id: string): string {
    if (!this.exists(id)) throw notFound(new WorldError(`There is no world "${id}"`))
    return this.dir(id)
  }

  exists(id: string): boolean {
    try {
      return fs.existsSync(path.join(this.dir(id), 'schema.json'))
    } catch {
      return false
    }
  }

  list(): WorldMeta[] {
    if (!fs.existsSync(ROOT)) return []
    return fs
      .readdirSync(ROOT, { withFileTypes: true })
      .filter((d) => d.isDirectory() && this.exists(d.name))
      .map((d) => this.meta(d.name))
      .sort((a, b) => a.name.localeCompare(b.name))
  }

  allTypeKeys(): string[] {
    if (!fs.existsSync(ROOT)) return []
    const out = new Set<string>([REGION_TYPE_KEY, PLACE_TYPE_KEY])
    for (const d of fs.readdirSync(ROOT, { withFileTypes: true })) {
      if (!d.isDirectory() || !this.exists(d.name)) continue
      for (const k of Object.keys(this.schema(d.name).types)) out.add(k)
    }
    return [...out]
  }

  meta(id: string): WorldMeta {
    const schema = this.schema(id)
    const m = this.manifest(id)
    return {
      id,
      name: m.name,
      types: Object.entries(schema.types).map(([key, t]) => ({ key, plural: t.plural, count: Object.keys(this.rawType(id, key)).length })),
      posts: this.board(id).length,
      player: m.player ?? null,
      rules: typeof m.rules === 'string' ? m.rules : '',
      tags: Array.isArray(m.tags) ? m.tags.filter((t): t is string => typeof t === 'string') : [],
      flags: m.flags && typeof m.flags === 'object' ? m.flags : {},
      launch: cleanWorldLaunch(m.launch),
      mainMap: this.listedMainMap(id),
      ...(m.pulseConfig ? { pulseConfig: cleanWorldPulseConfig(m.pulseConfig) } : {}),
      ...(m.knowledgeCues === true ? { knowledgeCues: true } : {}),
      updatedAt: m.updatedAt
    }
  }

  create(name: string, schema: WorldSchema = STARTER_SCHEMA): WorldMeta {
    const check = inspectSchema(schema)
    if (check.errors.length) throw new WorldError(`The schema has problems; fix these and save it again: ${check.errors.join('; ')}`)
    let id = slug(name)
    for (let n = 2; this.exists(id); n++) id = `${slug(name)}_${n}`
    const dir = this.dir(id)
    fs.mkdirSync(dir, { recursive: true })
    writeJson(path.join(dir, 'schema.json'), schema)
    writeJson(path.join(dir, 'manifest.json'), { name: name.trim() || id, updatedAt: Date.now() })
    writeJson(path.join(dir, 'board.json'), [])
    writeJson(path.join(dir, 'factions.json'), STARTER_FACTIONS)
    this.emit('changed', id)
    return this.meta(id)
  }

  rename(id: string, name: string): WorldMeta {
    const m = this.manifest(id)
    writeJson(path.join(this.dir(id), 'manifest.json'), { ...m, name: name.trim() || m.name, updatedAt: Date.now() })
    this.emit('changed', id)
    return this.meta(id)
  }

  duplicate(id: string, name: string): WorldMeta {
    if (!this.exists(id)) throw notFound(new WorldError(`There is no world "${id}"`))
    const base = slug(name || this.manifest(id).name)
    let copyId = base
    for (let n = 2; this.exists(copyId); n++) copyId = `${base}_${n}`
    const srcDir = this.dir(id)
    const dstDir = this.dir(copyId)
    fs.cpSync(srcDir, dstDir, { recursive: true })
    const m = readJson(path.join(dstDir, 'manifest.json'), { name: copyId, updatedAt: 0 })
    writeJson(path.join(dstDir, 'manifest.json'), { ...m, name: name.trim() || copyId, updatedAt: Date.now() })
    this.emit('changed', copyId)
    return this.meta(copyId)
  }

  delete(id: string): boolean {
    if (!this.exists(id)) return false
    removePath(this.dir(id))
    this.emit('changed', id)
    return true
  }

  schema(id: string): WorldSchema {
    if (!this.exists(id)) throw notFound(new WorldError(`There is no world "${id}"`))
    const raw = readJson<WorldSchema>(path.join(this.dir(id), 'schema.json'), STARTER_SCHEMA)
    if (!(PLACE_TYPE_KEY in (raw.types ?? {}))) return raw
    const { [PLACE_TYPE_KEY]: _builtIn, ...customTypes } = raw.types
    return { ...raw, types: customTypes }
  }

  saveSchema(id: string, schema: WorldSchema): WorldMeta {
    const { [PLACE_TYPE_KEY]: _builtIn, ...customTypes } = schema.types ?? {}
    const clean = { ...schema, types: customTypes }
    const check = inspectSchema(clean)
    if (check.errors.length) throw new WorldError(`The schema has problems; fix these and save it again: ${check.errors.join('; ')}`)
    writeJson(path.join(this.dir(id), 'schema.json'), clean)
    this.touch(id)
    return this.meta(id)
  }

  type(id: string, typeKey: string): WorldType {
    if (typeKey === REGION_TYPE_KEY) return REGION_TYPE
    if (typeKey === PLACE_TYPE_KEY) return PLACE_TYPE
    const schema = this.schema(id)
    const t = schema.types[typeKey]
    if (!t) throw new WorldError(`There is no type "${typeKey}". Set type to one of: ${[REGION_TYPE_KEY, PLACE_TYPE_KEY, ...Object.keys(schema.types)].join(', ')}.`)
    return t
  }

  private typeFile(id: string, typeKey: string): string {
    if (!/^[a-z][a-z0-9_]*$/.test(typeKey)) throw new WorldError(`There is no type "${typeKey}". Set type to one of${this.exists(id) ? `: ${Object.keys(this.schema(id).types).join(', ')}` : ' its lower-case type names'}.`)
    return path.join(this.dir(id), `${typeKey}.json`)
  }

  private templateType(id: string, typeKey: string): Record<string, unknown> {
    return readJson<Record<string, unknown>>(this.typeFile(id, typeKey), {})
  }

  rawType(id: string, typeKey: string, layer: WorldLayer = 'play'): Record<string, unknown> {
    const raw = this.templateType(id, typeKey)
    if (layer === 'template' || !this.play) return raw
    for (const [key, v] of Object.entries(this.play.records(id, typeKey))) {
      if (v === null) delete raw[key]
      else raw[key] = v
    }
    return raw
  }

  entities(id: string, typeKey: string, includeHidden = true, layer: WorldLayer = 'play'): Record<string, WorldEntity> {
    const t = this.type(id, typeKey)
    const raw = this.rawType(id, typeKey, layer)
    return Object.fromEntries(Object.entries(raw).map(([key, v]) => [key, normalEntity(t, v, includeHidden)]))
  }

  get(id: string, typeKey: string, key: string, includeHidden = true, layer: WorldLayer = 'play'): WorldEntity | null {
    const t = this.type(id, typeKey)
    const raw = this.rawType(id, typeKey, layer)[worldId(key)]
    return raw === undefined ? null : normalEntity(t, raw, includeHidden)
  }

  private changedRecord(t: WorldType, previous: Record<string, unknown>, entity: WorldEntity,
    before: WorldEntity, after: WorldEntity, by: WorldChanges[string]['by']) {
    const changes: WorldChanges = { ...((previous[CHANGES_KEY] ?? {}) as WorldChanges) }
    const at = nowStamp()
    for (const name of Object.keys(entity)) {
      if (name in t.fields && JSON.stringify(before[name]) !== JSON.stringify(after[name])) changes[name] = { by, at }
    }
    return { ...previous, ...entity, [CHANGES_KEY]: changes }
  }

  put(id: string, typeKey: string, key: string, entity: WorldEntity, layer: WorldLayer = 'template'): void {
    const t = this.type(id, typeKey)
    const raw = this.rawType(id, typeKey, layer)
    const k = worldId(key)
    const made = !(k in raw)
    const previous = (raw[k] && typeof raw[k] === 'object' ? raw[k] : {}) as Record<string, unknown>
    const before = normalEntity(t, previous)
    const after = normalEntity(t, { ...previous, ...entity })
    if (typeKey === PLACE_TYPE_KEY && (made || before.Inside !== after.Inside)) {
      const places = { ...this.entities(id, typeKey, true, layer), [k]: after }
      validateMapWrite('Cannot set parent for ' + k, () => {
        exteriorPlace(places, k)
        if (!made) validateGeography(this.outlineUses(id), places, this.rawType(id, REGION_TYPE_KEY, layer), [], this.storedCells(id))
      })
    }
    const by = currentActor().agentId
    const value = this.changedRecord(t, previous, entity, before, after, by)
    if (layer === 'play') this.playLayer().setRecord(id, typeKey, k, value)
    else {
      const template = this.templateType(id, typeKey)
      template[k] = value
      writeJson(this.typeFile(id, typeKey), template)
    }
    this.touch(id)
    timeline.record({ kind: 'world', entry: `${id}/${typeKey}/${k}`, action: made ? 'made' : 'changed', by })
  }

  changes(id: string, typeKey: string, layer: WorldLayer = 'play'): Record<string, WorldChanges> {
    return Object.fromEntries(Object.entries(this.rawType(id, typeKey, layer)).map(([key, v]) => [key, ((v as Record<string, unknown>)?.[CHANGES_KEY] ?? {}) as WorldChanges]))
  }

  private deleteRecordOnly(id: string, typeKey: string, k: string, layer: WorldLayer): boolean {
    if (!(k in this.rawType(id, typeKey, layer))) return false
    if (layer === 'play') this.playLayer().setRecord(id, typeKey, k, null)
    else {
      const template = this.templateType(id, typeKey)
      delete template[k]
      writeJson(this.typeFile(id, typeKey), template)
    }
    this.touch(id)
    return true
  }

  remove(id: string, typeKey: string, key: string, layer: WorldLayer = 'template'): boolean {
    if (layer === 'template' && typeKey === PLACE_TYPE_KEY) return this.removePlace(id, key)
    if (layer === 'template' && typeKey === REGION_TYPE_KEY) return this.removeRegion(id, key)
    return this.deleteRecordOnly(id, typeKey, worldId(key), layer)
  }

  removePlace(id: string, key: string): boolean {
    const places = this.entities(id, PLACE_TYPE_KEY, true, 'template')
    const k = worldId(key)
    const place = places[k] as Record<string, unknown> | undefined
    if (!place) return false
    if (Object.values(places).some(v => v.Inside === k)) {
      throw new WorldError('Reassign the Places inside ' + k + ' before deleting it.')
    }
    // Only the uses that place it change; no map is read or written.
    const placeThing = mapThingKey(PLACE_THING, k)
    for (const u of this.outlineUses(id)) {
      if (!u.entrances?.[k] && !u.layerOf?.[placeThing]) continue
      this.saveUseOnly(id, {
        ...forgetMapThing(u, placeThing),
        entrances: Object.fromEntries(Object.entries(u.entrances ?? {}).filter(([key]) => key !== k))
      })
    }
    return this.deleteRecordOnly(id, PLACE_TYPE_KEY, k, 'template')
  }

  removeRegion(id: string, key: string): boolean {
    const regions = this.rawType(id, REGION_TYPE_KEY, 'template')
    const k = worldId(key)
    const region = regions[k] as Record<string, unknown> | undefined
    if (!region) return false
    const parent = typeof region.Parent === 'string' && region.Parent !== k ? region.Parent : ''
    for (const [child, v] of Object.entries(regions)) {
      if (child !== k && (v as Record<string, unknown>)?.Parent === k) {
        this.put(id, REGION_TYPE_KEY, child, { Parent: parent })
      }
    }
    // Only the uses that hold it change; no map is read or written.
    const regionThing = mapThingKey(REGION_THING, k)
    for (const u of this.outlineUses(id)) {
      if (!Object.values(u.cellRegions ?? {}).includes(k) && !u.layerOf?.[regionThing]) continue
      this.saveUseOnly(id, {
        ...forgetMapThing(u, regionThing),
        cellRegions: Object.fromEntries(Object.entries(u.cellRegions ?? {}).filter(([, owner]) => owner !== k))
      })
    }
    return this.deleteRecordOnly(id, REGION_TYPE_KEY, k, 'template')
  }

  /** The file a world's maps are kept in (for backups). */
  usesFile(id: string): string {
    return path.join(this.dir(id), 'maps.json')
  }

  /** Changes whenever the world's maps (instances, triggers) are saved, so callers can tell them apart from the copy they last read without reading them. */
  mapUsesVersion(id: string): number {
    const file = this.usesFile(id)
    return fs.existsSync(file) ? fs.statSync(file).mtimeMs : 0
  }

  /** Which cells each of the world's maps has as stored, read a chunk at a time only as far as asked (see `chunkedCells`). */
  private storedCells(id: string): (use: WorldMapUse) => CellLookup {
    return (use) => {
      const stored = this.storedMap(id, use.map)
      if (!stored) throw notFound(new WorldError(`${id} has no map ${use.map}.`))
      return chunkedCells(stored.instance, this.mapChunkDir(id, use.map), use.cellRegions ?? {})
    }
  }

  /** The ids of the world's maps, from its list of maps alone (no map is read). */
  private mapIds(id: string): string[] {
    const file = this.usesFile(id)
    return fs.existsSync(file) ? attachedMapIds(readJson<unknown>(file, { maps: [] })) : []
  }

  /** The world's map list with every map read in without its chunks (unstamped), so no chunk file is read. */
  private outlineDocument(id: string): unknown {
    return this.readMapDocument(id, (instance, dir) => readOutline(instance, dir, false).map)
  }

  private readMapDocument(id: string, read: (instance: unknown, chunkDir: string) => unknown): unknown {
    const file = this.usesFile(id)
    if (!fs.existsSync(file)) return { maps: [] }
    const document = readJson<unknown>(file, null)
    if (!document) throw new WorldError('Empty map document for ' + id)
    return { ...(document as Record<string, unknown>), maps: mapRows(document).map((row) => this.withInstance(id, row, read)) }
  }

  /** A world's map row with its map read in (by `read`) from the map's own file. */
  private withInstance(id: string, row: Record<string, unknown>, read: (instance: unknown, chunkDir: string) => unknown): Record<string, unknown> {
    const map = String(row.map)
    inOwnFile(id, row)
    const file = this.mapFile(id, map)
    return fs.existsSync(file) ? { ...row, instance: read(readJson<unknown>(file, null), this.mapChunkDir(id, map)) } : row
  }

  /** The own files of the world's maps that have one (each map's outline; its chunks are beside it), from its list of maps alone. */
  mapFiles(id: string): { map: string; file: string }[] {
    return this.mapIds(id).map((map) => ({ map, file: this.mapFile(id, map) })).filter((f) => fs.existsSync(f.file))
  }

  /** Whether a world keeps its copy of a map in its own file. */
  keepsMapFile(id: string, map: string): boolean {
    return fs.existsSync(this.mapFile(id, map))
  }

  /**
   * Writes one of the world's maps into its own file from a map read a chunk at a time, replacing whatever that file
   * held: its own file, then its chunks a bake batch at a time (each checked against its layer first), so it is never
   * held whole; its overview is drawn again. The world's list of maps is not written.
   */
  putMapFile(id: string, mapId: string, read: ChunkedMapRead): void {
    const map = validateMapWrite('Cannot save ' + mapId + ' in ' + id, () => {
      const map = cleanMap(read.outline, mapId)
      validateMapContent(map)
      return map
    })
    fs.mkdirSync(path.join(this.dir(id), 'maps'), { recursive: true })
    let first = true
    for (const edit of mapEdits({ ...read, outline: map }, engineBakeBatch())) {
      validateMapWrite('Cannot save ' + mapId + ' in ' + id, () => {
        const stored = first ? {} : readJson<unknown>(this.mapFile(id, mapId), {})
        writeJson(this.mapFile(id, mapId), writeChunkParts(stored, map, checkedCells(edit.cells), checkedParts(edit.parts), this.mapChunkDir(id, mapId)))
      })
      first = false
    }
    redrawOverview(this.mapOverviews(id, mapId), this.mapFileRead(id, mapId)!)
  }

  /** The file a world's copy of a map is kept in, on its own. */
  mapFile(id: string, map: string): string {
    return path.join(this.dir(id), 'maps', chunkFolderName(map) + '.json')
  }

  /** The folder a world's copy of a map keeps its chunks in. */
  mapChunkDir(id: string, map: string): string {
    return path.join(this.dir(id), 'maps', chunkFolderName(map))
  }

  /** A world's copy of a map read from its own file a chunk at a time, whether or not the world lists it yet; null with no file. */
  mapFileRead(id: string, map: string): ChunkedMapRead | null {
    const file = this.mapFile(id, map)
    return fs.existsSync(file) ? storedMapRead(readJson<unknown>(file, null), this.mapChunkDir(id, map), map) : null
  }

  /** A world's copy of a map's overview, kept beside its chunks. */
  mapOverviews(id: string, map: string): MapOverviews {
    return new MapOverviews(this.mapChunkDir(id, map) + OVERVIEW_FOLDER)
  }

  /**
   * Writes the list of the world's maps, with how they link (places, regions, triggers), into the world's map file;
   * each map stays in its own file. The files of maps no longer in the world go.
   */
  private writeMapDocument(id: string, document: Record<string, unknown>): void {
    const rows = mapRows(document)
    const named = [...rows.map((row) => String(row.map)), ...(this.making.get(id) ?? [])]
    const kept = new Set(named.flatMap((map) => [chunkFolderName(map), chunkFolderName(map) + '.json', chunkFolderName(map) + OVERVIEW_FOLDER]))
    // Rows carry their map's outline at most, never written over the map's own file.
    const stored = rows.map(({ instance: _outline, ...row }) => row)
    const folder = path.join(this.dir(id), 'maps')
    if (fs.existsSync(folder)) for (const name of fs.readdirSync(folder)) if (!kept.has(name)) removeChunks(path.join(folder, name))
    writeJson(this.usesFile(id), { ...document, maps: stored })
  }

  /** A world's map row and its map as stored, without reading its chunks; null when the world has no such map. */
  private storedMap(id: string, mapId: string): { row: Record<string, unknown>; instance: unknown } | null {
    const file = this.usesFile(id)
    if (!fs.existsSync(file)) return null
    const row = mapRows(readJson<unknown>(file, { maps: [] })).find((r) => r.map === mapId)
    if (!row) return null
    inOwnFile(id, row)
    const own = this.mapFile(id, mapId)
    const instance = fs.existsSync(own) ? readJson<unknown>(own, null) : null
    if (instance === null) throw new WorldError(`${mapId} in ${id} has no map file.`)
    return { row, instance }
  }

  /**
   * One of the world's maps without its chunks, to be read a chunk at a time (`mapChunks`); null when the world has no
   * such map. `stamped` adds each chunk's saved version and the map's `version`, for following changes (Play windows).
   */
  mapOutline(id: string, mapId: string, stamped = true): WorldMapOutline | null {
    const stored = this.storedMap(id, mapId)
    if (!stored) return null
    const outline = readOutline(stored.instance, this.mapChunkDir(id, mapId), stamped)
    const [use] = cleanMapUses({ maps: [{ ...stored.row, instance: outline.map }] })
    const play = this.play
    return { use: { ...use, stand: play ? play.stand(id, use.map) : {} }, layers: outline.layers, version: outline.version, overview: this.mapOverviews(id, mapId).ready }
  }

  /** Every one of the world's maps without its chunks (see `mapOutline`), and what could not be read. */
  mapOutlines(id: string, stamped = true): { outlines: WorldMapOutline[]; errors: string[] } {
    const file = this.usesFile(id)
    if (!fs.existsSync(file)) return { outlines: [], errors: [] }
    const play = this.play
    const outlines: WorldMapOutline[] = []
    const errors: string[] = []
    for (const row of mapRows(readJson<unknown>(file, { maps: [] }))) {
      try {
        const stored = this.storedMap(id, String(row.map))
        if (!stored) continue
        const outline = readOutline(stored.instance, this.mapChunkDir(id, String(row.map)), stamped)
        const read = readWorldMaps({ maps: [{ ...row, instance: outline.map }] })
        errors.push(...read.errors)
        for (const use of read.uses) outlines.push({ use: { ...use, stand: play ? play.stand(id, use.map) : {} }, layers: outline.layers, version: outline.version, overview: this.mapOverviews(id, String(row.map)).ready })
      } catch (err) {
        if (isVaultLocked(err)) throw err
        errors.push(String(row.map) + ': ' + (err instanceof Error ? err.message : String(err)))
      }
    }
    return { outlines, errors }
  }

  /** Every one of the world's maps without its chunks and unstamped (see `mapOutline`); throws when one can't be read. */
  mapOutlineList(id: string): WorldMapOutline[] {
    const { outlines, errors } = this.mapOutlines(id, false)
    if (errors.length) throw new WorldError(`Maps of ${id} could not be read: ${errors.join('; ')}`)
    return outlines
  }

  /** Every one of the world's maps as used, each map without its chunks (see `mapOutlineList`). */
  outlineUses(id: string): WorldMapUse[] {
    return this.mapOutlineList(id).map((o) => o.use)
  }

  /** One of the world's maps as used, the map without its chunks; null when the world has no such map. */
  outlineUse(id: string, mapId: string): WorldMapUse | null {
    return this.mapOutline(id, mapId, false)?.use ?? null
  }

  /** Some chunks of one of the world's maps as they are drawn at middle zoom, per tile layer by chunk key (see `ChunkPictureFiles.read`). */
  mapPictures(id: string, mapId: string, want: Record<string, string[]>): SavedChunkPictures {
    const read = this.mapRead(id, mapId)
    if (!read) throw notFound(new WorldError(`${id} has no map ${mapId}.`))
    return this.mapOverviews(id, mapId).chunkPictures.read(read, this.mapChunkDir(id, mapId), checkedWant(want))
  }

  /** Pictures of one level of one map layer of a world's map's overview, by key. */
  mapOverview(id: string, mapId: string, layer: string, level: number, keys: readonly string[]): Record<string, string | null> {
    const instance = this.outlineUse(id, mapId)?.instance
    if (!instance) throw notFound(new WorldError(`${id} has no map ${mapId}.`))
    if (!mapSpaces(instance).some((l) => l.id === layer)) throw notFound(new WorldError(`${mapId} has no map layer ${layer}.`))
    return this.mapOverviews(id, mapId).read(layer, level, keys)
  }

  /** Some chunks of one of the world's maps, per layer id by chunk key (chunks the map doesn't have are left out). */
  mapChunks(id: string, mapId: string, want: Record<string, string[]>): Record<string, Record<string, unknown>> {
    const asked = checkedWant(want)
    const stored = this.storedMap(id, mapId)
    if (!stored) throw notFound(new WorldError(`${id} has no map ${mapId}.`))
    return readChunkParts(stored.instance, this.mapChunkDir(id, mapId), asked)
  }

  oldStand(id: string): Record<string, Record<string, Standing>> {
    return Object.fromEntries(this.outlineUses(id).map((u) => [u.map, u.stand]))
  }

  /**
   * Makes the world's maps these, carried in (an import): each written anew from its parts packed by chunk (`packedMap`),
   * with how the world uses it (`instance` its outline). Maps the world had that aren't among them go. No map is read or
   * joined whole. Returns every map's use, each with its outline.
   */
  putMaps(id: string, carried: { use: WorldMapUse; map: ChunkedMapRead }[]): WorldMapUse[] {
    const file = this.usesFile(id)
    const document = fs.existsSync(file) ? readJson<Record<string, unknown>>(file, { maps: [] }) : { maps: [] }
    const prior = new Map(mapRows(document).map((row) => [String(row.map), row]))
    const { uses, edits } = validateMapWrite('Cannot save world maps for ' + id, () => {
      const edits = new Map<string, ChunkedMapRead>()
      const uses = carried.map(({ use, map }) => {
        const [clean] = cleanMapUses({ maps: [{ ...use, instance: map.outline }] })
        if (!clean) throw new WorldError(`A map carried into ${id} is damaged.`)
        validateMapContent(clean.instance)
        edits.set(clean.map, { ...map, outline: clean.instance })
        return clean
      })
      const places = this.entities(id, PLACE_TYPE_KEY, true, 'template')
      const regions = this.templateType(id, REGION_TYPE_KEY)
      // Cells are looked for in the carried maps a chunk at a time (each chunk is checked as it is written).
      validateGeography(uses, places, regions, [], (use) => readCells(edits.get(use.map)!, use.cellRegions ?? {}))
      return { uses, edits }
    })
    for (const [map, read] of edits) this.putMapFile(id, map, read)
    const rows = uses.map((use) => {
      const { instance: _outline, ...row } = storedAttachment(use, prior.get(use.map))
      return row
    })
    this.writeMapDocument(id, { ...document, maps: rows })
    const play = this.play
    if (play) for (const u of uses) if (JSON.stringify(u.stand) !== JSON.stringify(play.stand(id, u.map))) play.setStand(id, u.map, u.stand)
    this.keepMainMap(id)
    this.touch(id)
    return this.outlineUses(id)
  }

  /**
   * Saves how the world uses one of its maps (triggers, links, entrances, gating, standing) and leaves every stored map
   * as it is, reading none of their chunks: for callers that hold a map a chunk at a time, whose `use.instance` is only
   * its outline.
   */
  saveUseOnly(id: string, use: WorldMapUse): WorldMapUse {
    return this.writeUse(id, use)
  }

  /**
   * Saves an edit to one of the world's maps held a chunk at a time: how the world uses it (as `saveUseOnly` does), the
   * map's outline and cells, and only the chunks the edit changed. No other chunk is read or written.
   */
  saveMapParts(id: string, use: WorldMapUse, edit: MapEdit, create?: AtlasCreationRecord): WorldMapUse {
    if (!edit || typeof edit !== 'object' || edit.map?.id !== use.map) throw new WorldError('A map edit must be for the map it is saved with.')
    const stored = this.storedMap(id, use.map)
    if (!stored) throw notFound(new WorldError(`${id} has no map ${use.map}.`))
    const checked = validateMapWrite('Cannot save ' + use.map + ' in ' + id, () => {
      const map = cleanMap(edit.map, use.map)
      validateMapContent(map)
      const checked = { map, cells: checkedCells(edit.cells), parts: checkedParts(edit.parts) }
      checkChunkParts(checked.map, checked.cells, checked.parts)
      return checked
    })
    const saved = this.writeUse(id, { ...use, instance: checked.map }, create, checked)
    const before = this.mapRead(id, use.map)
    validateMapWrite('Cannot save ' + use.map + ' in ' + id, () =>
      writeJson(this.mapFile(id, use.map), writeChunkParts(stored.instance, checked.map, checked.cells, checked.parts, this.mapChunkDir(id, use.map)))
    )
    keepOverview(this.mapOverviews(id, use.map), before, this.mapRead(id, use.map)!, checked.parts)
    this.touch(id)
    this.emit('mapSaved', id, saved.instance)
    return saved
  }

  /**
   * Saves an edit that may remake cells (land applied, an update from the template) as `saveMapParts` does, the map's
   * regions staying in place: a new cell takes the region that covered its spot, unless `first` already says whose it is
   * (a cell that comes back when a change that failed is put back, or one of a complete map taking another's place).
   */
  saveMapInPlace(id: string, use: WorldMapUse, edit: MapEdit, first: Readonly<Record<string, string>>): WorldMapUse {
    const regions = use.cellRegions ?? {}
    const next = { ...use, instance: edit.map }
    if (!Object.keys(regions).length && !Object.keys(first).length) return this.saveMapParts(id, next, edit)
    const was = this.mapRead(id, use.map)
    if (!was) throw notFound(new WorldError(`${id} has no map ${use.map}.`))
    const cells = editCellChange(was, edit)
    const cellRegions = carryOwners(regions, cells)
    for (const cell of cells.made) if (first[cell]) cellRegions[cell] = first[cell]
    return this.saveMapParts(id, { ...next, cellRegions }, edit)
  }

  /**
   * Saves how the world uses one of its maps; `use.instance` is only its outline, and no map is written (`saveMapParts`
   * writes the chunks of an edit, `edit`). The world's other maps are never read or written.
   */
  private writeUse(id: string, use: WorldMapUse, create?: AtlasCreationRecord, edit?: MapEdit): WorldMapUse {
    const document = this.outlineDocument(id)
    const ids = attachedMapIds(document)
    const index = ids.indexOf(use.map)
    if (index < 0) throw new WorldError('Map is not attached: ' + use.map)
    const rows = mapRows(document)
    const [stored] = cleanMapUses({ maps: [rows[index]] })
    const by = currentActor().agentId
    // An outline has no cells: the stored map is asked, reading only what it must.
    const kept = this.storedMap(id, use.map)
    if (!kept) throw notFound(new WorldError(`${id} has no map ${use.map}.`))
    const cellsOf = () => chunkedCells(kept.instance, this.mapChunkDir(id, use.map), stored.cellRegions ?? {}, edit)
    const { clean, record } = validateMapWrite('Cannot save ' + use.map + ' in ' + id, () => {
      const [clean] = cleanMapUses({ maps: [use] })
      const places = this.entities(id, PLACE_TYPE_KEY, true, 'template')
      const regions = this.templateType(id, REGION_TYPE_KEY)
      let record: Record<string, unknown> | undefined
      if (create) {
        const { type, key, name, parent } = create
        if (type !== REGION_TYPE_KEY && type !== PLACE_TYPE_KEY) throw new WorldError('Invalid Atlas record type.')
        const region = type === REGION_TYPE_KEY
        const records = region ? regions : places
        if (!key || key !== worldId(key) || !name.trim() || key in records) throw new WorldError('Choose a unique ' + type + ' name.')
        if (parent && !Object.hasOwn(records, parent)) throw new WorldError('Missing parent ' + parent)
        if (region ? !Object.values(clean.cellRegions ?? {}).includes(key) : !clean.entrances?.[key]) {
          throw new WorldError('Missing placement for ' + key)
        }
        const t = this.type(id, type)
        const entity: WorldEntity = { Name: name, ...(parent ? { [region ? 'Parent' : 'Inside']: parent } : {}) }
        const after = normalEntity(t, entity)
        record = this.changedRecord(t, {}, entity, normalEntity(t, {}), after, by)
        records[key] = after
      }
      if (JSON.stringify(clean.entrances) === JSON.stringify(stored.entrances)) {
        validateMapGeography(clean, places, regions, cellsOf)
      } else {
        const neighbours = rows.flatMap((row, i) => i === index ? [] : [{
          map: ids[i], entrances: readGeography({ entrances: row.entrances }).entrances
        }])
        validateGeography([clean], places, regions, neighbours, cellsOf)
      }
      return { clean, record }
    })

    // Keep all other attachments and the template's standing exactly as stored. Outlines are never written over their maps.
    const before = [...rows]
    const maps = [...rows]
    maps[index] = storedAttachment(clean, rows[index])
    const play = this.play
    const previousStand = play?.stand(id, use.map)
    const move = !!play && JSON.stringify(previousStand) !== JSON.stringify(clean.stand)
    this.writeMapDocument(id, { ...(document as Record<string, unknown>), maps })
    try {
      if (play && move) play.setStand(id, use.map, clean.stand)
      if (create && record) {
        const records = this.templateType(id, create.type)
        writeJson(this.typeFile(id, create.type), { ...records, [create.key]: record })
      }
    } catch (error) {
      this.writeMapDocument(id, { ...(document as Record<string, unknown>), maps: before })
      if (play && move && previousStand) play.setStand(id, use.map, previousStand)
      throw error
    }
    this.touch(id)
    if (create) timeline.record({ kind: 'world', entry: [id, create.type, create.key].join('/'), action: 'made', by })
    return clean
  }

  /** Where everyone stands on one of the world's maps in the save in play; the map itself is not written. */
  saveStand(id: string, mapId: string, stand: Record<string, Standing>): void {
    if (!this.mapIds(id).includes(mapId)) throw new WorldError('Map is not attached: ' + mapId)
    const play = this.play
    if (!play) throw new WorldError(`${id} has no save in play to stand in.`)
    play.setStand(id, mapId, cleanStand(stand))
    this.touch(id)
  }

  /** The world's world layers (`WorldLayerDef`), kept with its map list; the maps themselves are not read. */
  worldLayers(id: string): WorldLayerDef[] {
    const file = this.usesFile(id)
    if (!fs.existsSync(file)) return []
    return cleanWorldLayers(readJson<unknown>(file, { maps: [] }))
  }

  /** Saves the world's world layers; every map they list must be one of the world's. No map is written. */
  saveWorldLayers(id: string, layers: WorldLayerDef[]): WorldLayerDef[] {
    const file = this.usesFile(id)
    const document = fs.existsSync(file) ? readJson<Record<string, unknown>>(file, { maps: [] }) : { maps: [] }
    const clean = validateMapWrite('Cannot save the world layers of ' + id, () => {
      const read = cleanWorldLayers({ worldLayers: layers })
      const attached = new Set(attachedMapIds(document))
      const stray = read.flatMap((l) => l.maps).filter((m) => !attached.has(m))
      if (stray.length) throw new WorldError('Not maps of ' + id + ': ' + stray.join(', '))
      return read
    })
    writeJson(file, { ...document, worldLayers: clean })
    this.touch(id)
    return clean
  }

  /** The world's maps by id, with the Map Studio map each was made from, from its list of maps alone (no map is read). */
  mapTemplates(id: string): { map: string; template: string }[] {
    const file = this.usesFile(id)
    return fs.existsSync(file) ? mapRows(readJson<unknown>(file, { maps: [] })).map((row) => ({ map: String(row.map), template: String(row.template ?? '') })) : []
  }

  /** Map copies being made, by world, that its list doesn't name yet: their files are kept. */
  private readonly making = new Map<string, Set<string>>()

  /** An id for a new map of the world made from `template`, kept for it until `addMaps` lists it or `dropCopies` gives it up. */
  claimMapId(id: string, template: string): string {
    const making = this.making.get(id) ?? new Set<string>()
    const listed = new Set(this.mapIds(id))
    const map = freeName(template, (next) => listed.has(next) || making.has(next) || this.keepsMapFile(id, next), (name, n) => `${name}_${n}`)
    this.making.set(id, making.add(map))
    return map
  }

  /** A Map Studio map as a map of a world: under its own id and name, leading where `link` says. */
  private templateAs(template: string, map: string, name: string, link: MapLink): ChunkedMapRead {
    const read = maps.read(template)
    if (!read) throw notFound(new WorldError(`There is no map "${template}" in Map Studio.`))
    return { ...read, outline: { ...link(read.outline), id: map, name } }
  }

  /**
   * Makes the files of a new map of the world (`map`, from `claimMapId`) by copying its template's as they are: no chunk
   * is read but to note each one's baseline, one at a time. The world has the map once `addMaps` lists it.
   */
  copyTemplate(id: string, made: Pick<WorldMapUse, 'map' | 'template' | 'leadsTo'> & { name: string }, link: MapLink): WorldMapUse {
    const { name, ...as } = made
    const read = this.templateAs(as.template, as.map, name, link)
    const clean = validateMapWrite('Cannot add ' + name + ' to ' + id, () => {
      const [clean] = cleanMapUses({ maps: [{ ...as, instance: read.outline, templateHashes: templateHashes(read), cellRegions: {}, entrances: {}, stand: {} }] })
      validateMapContent(clean.instance)
      return clean
    })
    const file = this.mapFile(id, as.map)
    const dir = this.mapChunkDir(id, as.map)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    maps.copyFiles(as.template, file, dir, { id: as.map, name })
    const edit = outlineEdit({ map: read.outline, layers: this.mapFileRead(id, as.map)!.layers }, clean.instance)
    writeJson(file, writeChunkParts(readJson<unknown>(file, {}), edit.map, edit.cells, edit.parts, dir))
    return clean
  }

  /** Lists maps made by `copyTemplate` as the world's, all in one write; no other map of the world is read or written. */
  addMaps(id: string, uses: readonly WorldMapUse[]): void {
    const document = this.outlineDocument(id)
    const rows = uses.map((use) => {
      const { instance: _outline, ...row } = storedAttachment(use)
      return row
    })
    this.writeMapDocument(id, { ...(document as Record<string, unknown>), maps: [...mapRows(document), ...rows] })
    for (const use of uses) this.making.get(id)?.delete(use.map)
    this.keepMainMap(id)
    this.touch(id)
  }

  /** Gives up maps that were being made: their files and ids go. */
  dropCopies(id: string, made: readonly string[]): void {
    for (const map of made) {
      if (!this.making.get(id)?.delete(map)) continue
      removeChunks(this.mapChunkDir(id, map))
      this.mapOverviews(id, map).clear()
      removePath(this.mapFile(id, map))
    }
  }

  /** Gives one of the world's maps another name; its id stays, so everything that leads to it still does. */
  renameMap(id: string, mapId: string, name: string): WorldMapUse {
    const outline = this.mapOutline(id, mapId, false)
    if (!outline) throw notFound(new WorldError(`${id} has no map ${mapId}.`))
    const next = name.trim()
    if (!next) throw new WorldError('A map needs a name.')
    return this.saveMapParts(id, outline.use, outlineEdit({ map: outline.use.instance, layers: outline.layers }, { ...outline.use.instance, name: next }))
  }

  /**
   * Removes a map from the world, with the place entrances on it and the doors of its other maps that lead to it; no
   * map is read or written. Refused when a Place left behind could no longer be reached from the Place it is in.
   */
  dropMap(id: string, mapId: string): WorldMapUse[] {
    const document = this.outlineDocument(id)
    const kept = mapRows(document).flatMap((row) => {
      if (row.map === mapId) return []
      const { entrances } = readGeography({ entrances: row.entrances })
      if (!Object.values(entrances).some((e) => e.doors.some((d) => d.destination === mapId))) return [{ row, entrances }]
      const left = Object.fromEntries(
        Object.entries(entrances).flatMap(([place, entry]) => {
          const doors = entry.doors.filter((d) => d.destination !== mapId)
          return doors.length ? [[place, { ...entry, doors }]] : []
        })
      )
      return [{ row: { ...row, entrances: left }, entrances: left }]
    })
    validateMapWrite('Cannot remove ' + mapId + ' from ' + id, () =>
      validateGeography([], this.entities(id, PLACE_TYPE_KEY, true, 'template'), {}, kept.map(({ row, entrances }) => ({ map: String(row.map), entrances })))
    )
    this.writeMapDocument(id, { ...(document as Record<string, unknown>), maps: kept.map(({ row }) => row) })
    if (cleanWorldLaunch(this.manifest(id).launch).startingMap === mapId) this.setLaunch(id, { startingMap: null })
    this.keepMainMap(id)
    this.touch(id)
    const layers = this.worldLayers(id)
    if (worldLayerOf(layers, mapId)) this.saveWorldLayers(id, withMapOnLayer(layers, mapId, null))
    return this.outlineUses(id)
  }

  /**
   * Brings one of the world's maps up to its template (see `refreshTemplate`), leading where `link` says; both are read a
   * chunk at a time and only the chunks that change are written. Its name stays its own, and its regions stay in place.
   */
  refreshMap(id: string, mapId: string, reset: boolean, link: MapLink = (map) => map, leadsTo?: Record<string, string>): WorldMapUse {
    const found = this.outlineUse(id, mapId)
    const instance = this.mapRead(id, mapId)
    if (!found || !instance) throw new WorldError('Map is not attached: ' + mapId)
    const use = leadsTo ? { ...found, leadsTo } : found
    const template = this.templateAs(use.template, mapId, use.instance.name, link)
    const uses = this.outlineUses(id)
    const next = refreshTemplate(use, instance, template, reset, (layer) => doorMarks(uses, mapId, layer, (place) => place).map((mark) => mark.at))
    const regions = found.cellRegions ?? {}
    // One complete map in place of another (a file imported over the template) takes over its regions too.
    const had = mapSpaces(instance.outline).map((l) => l.id)
    const has = mapSpaces(next.use.instance).map((l) => l.id)
    const gone = had.filter((space) => !has.includes(space))
    const come = has.filter((space) => !had.includes(space))
    const parents = gone.length === 1 && come.length === 1 && Object.keys(regions).length ? takenOver(instance, gone[0], template, come[0]) : {}
    const first = { ...regions, ...Object.fromEntries(Object.entries(parents).flatMap(([cell, was]) => (regions[was] ? [[cell, regions[was]]] : []))) }
    let saved = next.use
    for (const edit of refreshEdits(next.edit, next.taken, template, engineBakeBatch())) saved = this.saveMapInPlace(id, saved, edit, first)
    return saved
  }

  /**
   * Gives one of the world's maps new cells made from its tiles, `batch` chunks at a time, each batch saved as it is made
   * (see `makeCellsInBatches`); reported as work on the map.
   */
  async makeMapCells(id: string, mapId: string, batch: number): Promise<WorldMapUse> {
    const use = this.outlineUse(id, mapId)
    const read = use ? this.mapRead(id, mapId) : null
    if (!use || !read) throw notFound(new WorldError(`${id} has no map ${mapId}.`))
    let saved = use
    await engineWork.run({ label: `Making cells for ${read.outline.name}`, area: 'maps', unit: 'sections', subject: mapId, made: { kind: 'world', id }, kept: true, blocking: true, immediate: true, cancellable: true }, (work) =>
      makeCellsInBatches(read, terrainSource(), (edit) => (saved = this.saveMapParts(id, { ...saved, instance: edit.map }, edit)), batch, work)
    )
    return saved
  }

  /** One of the world's maps read a chunk at a time (its outline now, each chunk when asked for); null when the world has no such map. */
  mapRead(id: string, mapId: string): ChunkedMapRead | null {
    const stored = this.storedMap(id, mapId)
    return stored ? storedMapRead(stored.instance, this.mapChunkDir(id, mapId), mapId) : null
  }

  oldJourneys(id: string): Record<string, JourneyEntry[]> {
    const raw = readJson<Record<string, JourneyEntry[]>>(path.join(this.dir(id), 'journeys.json'), {})
    return raw && typeof raw === 'object' ? raw : {}
  }

  journeys(id: string): Record<string, JourneyEntry[]> {
    return this.play ? this.play.journeys(id) : {}
  }

  addJourney(id: string, sheet: string, kind: JourneyKind, text: string): JourneyEntry {
    const entry: JourneyEntry = { at: nowStamp(), kind, text }
    this.playLayer().addJourney(id, sheet, entry)
    this.touch(id)
    return entry
  }

  /** The worlds with a map made from this Map Studio map. */
  usingMap(template: string): WorldMeta[] {
    return this.list().filter((w) => this.mapTemplates(w.id).some((m) => m.template === template))
  }

  async previewCells(map: MapData): Promise<CellPreview> {
    const stored = maps.read(map.id)
    if (!stored) throw notFound(new WorldError('Missing map ' + map.id))
    const terrain = terrainSource()
    const into = collisionLayersIn(map.layers)
    if (into.length !== 1) throw new WorldError('An imported map comes in as one complete map; this one has ' + into.length + '.')
    // The stored map is read a chunk at a time: its terrain to compare, its cells (whole) only to keep them.
    const old = collisionLayersIn(stored.outline.layers)
    const space = mapSpace(map, into[0].id)
    const keeps = old.length === 1 && stored.layers[old[0].id]?.cells !== undefined && sameTerrainChunked(mapSpace(stored.outline, old[0].id), chunkReadOf(stored), space, terrain)
    const kept = keeps ? (readCellLayer(stored, old[0].id) as MapLayerData | null)?.cells : undefined
    const subdivision = kept ?? (await bakeCells(map, into[0].id, terrain))
    const withCells = withMapCells(map, into[0].id, subdivision)
    const before = readCellIds(stored)
    const after = MapCells.of(mapSpace(withCells, into[0].id)).ids()
    const removed = [...before].filter(id => !after.has(id))
    const added = [...after].filter(id => !before.has(id))
    // The file's one complete map takes the place of the old one, regions and all; of several, whose place it takes is not known.
    const change: CellChange =
      old.length === 1
        ? { removed, made: added, keepsOwners: true, parentOf: takenOver(stored, old[0].id, wholeMapRead(withCells), into[0].id) }
        : { removed, made: added, keepsOwners: false }
    return { map: withCells, subdivision, box: mapBounds(space), removed, added, conflicts: this.cellLosses(map.id, change) }
  }

  /** What goes, in every world using a map template, when its cells change so. */
  cellLosses(mapId: string, change: CellChange): CellLoss[] {
    requireId(mapId, 'Map')
    const ids = (list: unknown) => Array.isArray(list) && list.every((id) => typeof id === 'string')
    if (!ids(change?.removed) || !ids(change.made)) throw new WorldError('Removed and made cells must be lists of cell ids.')
    if (change.parentOf !== undefined && (!change.parentOf || typeof change.parentOf !== 'object' || !ids(Object.values(change.parentOf)))) throw new WorldError('What each made cell takes over from must be a cell id.')
    const uses = this.usingMap(mapId).flatMap((w) => {
      const regions = this.entities(w.id, REGION_TYPE_KEY, true, 'template')
      return this.outlineUses(w.id)
        .filter((u) => u.template === mapId)
        .map((u) => ({ world: w.id, worldName: w.name, cellRegions: u.cellRegions, regionName: (key: string) => placeName(regions, key) }))
    })
    return cellLosses(uses, change)
  }


  oldBoard(id: string): WorldPost[] {
    const list = readJson<WorldPost[]>(path.join(this.dir(id), 'board.json'), [])
    return Array.isArray(list) ? list : []
  }

  board(id: string): WorldPost[] {
    return this.play ? this.play.board(id) : []
  }

  post(id: string, author: string, to: string, message: string): WorldPost {
    const entry: WorldPost = { at: nowStamp(), author, to: to || 'ALL', message }
    this.playLayer().setBoard(id, [...this.board(id), entry])
    this.touch(id)
    return entry
  }

  editPost(id: string, index: number, message: string | null): WorldPost[] {
    const list = [...this.board(id)]
    if (index < 0 || index >= list.length) throw new WorldError('There is no such post')
    if (message === null) list.splice(index, 1)
    else list[index] = { ...list[index], message, edited: true }
    this.playLayer().setBoard(id, list)
    this.touch(id)
    return list
  }

  private play: PlayLayer | null = null

  setPlayLayer(layer: PlayLayer): void {
    this.play = layer
  }

  private playLayer(): PlayLayer {
    if (!this.play) throw new WorldError('Saves are not ready yet.')
    return this.play
  }
}

export const worlds = new WorldStore()

