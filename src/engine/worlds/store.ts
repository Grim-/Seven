import { cleanWorldPulseConfig, type WorldPulseConfig } from '@shared/game/worldPulse'
import { generateSubdivision, sameTerrain, subdivisionSize, type CellPreview } from '@shared/game/subdivision'
import { validateMapWrite } from '../maps/validation'
import type { PlaceVisit } from '@shared/game/interior'
import { isVaultLocked } from '@shared/sealed'
import { notFound } from '@shared/errors'
import fs from 'node:fs'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import { CHANGES_KEY, PLACE_TYPE, PLACE_TYPE_KEY, REGION_TYPE, REGION_TYPE_KEY, STARTER_SCHEMA, cleanWorldLaunch, inspectSchema, normalEntity, worldId, type WorldChanges, type WorldEntity, type WorldLaunch, type WorldMeta, type WorldPost, type WorldSchema, type WorldType } from '@shared/world'
import { dataRoot } from '../util/paths'
import { readJson, removePath, writeJson } from '../util/fs'
import { exteriorPlace, parentOf, readGeography } from '@shared/game/geography'
import { refreshTemplate, templateHashes } from './mapTemplate'
import { validateGeography, validateMapGeography } from './geography'
import { mapRows, type AtlasCreationRecord, readWorldMaps, attachedMapIds, cleanMapUses, type MapData, forgetMapThing, mapThingKey, PLACE_THING, REGION_THING, type JourneyEntry, type JourneyKind, type Standing, type WorldMapUse } from '@shared/maps'
import { STARTER_FACTIONS } from '@shared/game/factions'
import { maps, validateMapContent } from '../maps/store'
import { noteFailure } from '../util/report'
import { currentActor } from '../timeline/actor'
import { timeline } from '../timeline/store'

export class WorldError extends Error {}

function storedAttachment(use: WorldMapUse, row?: Record<string, unknown>) {
  // Live standing belongs to the save. Retain the original World record on disk.
  return { ...row, ...use, stand: row?.stand ?? {} }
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

  private manifest(id: string): { name: string; updatedAt: number; player?: string | null; rules?: string; tags?: unknown; flags?: Record<string, string | number | boolean>; launch?: unknown; pulseConfig?: Partial<WorldPulseConfig>; knowledgeCues?: unknown } {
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
        if (!made) validateGeography(this.templateUses(id), places, this.rawType(id, REGION_TYPE_KEY, layer))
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
    const uses = this.mapUses(id)
    const placeThing = mapThingKey(PLACE_THING, k)
    if (uses.some((u) => Boolean(u.entrances?.[k] || u.layerOf?.[placeThing]))) {
      this.saveMapUses(
        id,
        uses.map((u) => ({
          ...forgetMapThing(u, placeThing),
          entrances: Object.fromEntries(Object.entries(u.entrances ?? {}).filter(([key]) => key !== k)),
        }))
      )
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
    const uses = this.mapUses(id)
    const regionThing = mapThingKey(REGION_THING, k)
    if (uses.some(u => Object.values(u.cellRegions ?? {}).includes(k) || u.layerOf?.[regionThing] || u.links?.some(l => l.from === regionThing || l.to === regionThing))) {
      this.saveMapUses(
        id,
        uses.map((u) => ({
          ...forgetMapThing(u, regionThing),
          cellRegions: Object.fromEntries(Object.entries(u.cellRegions ?? {}).filter(([, owner]) => owner !== k)),
        }))
      )
    }
    return this.deleteRecordOnly(id, REGION_TYPE_KEY, k, 'template')
  }

  private usesFile(id: string): string {
    return path.join(this.dir(id), 'maps.json')
  }

  /** Changes whenever the world's maps (instances, triggers) are saved, so callers can tell them apart from the copy they last read without reading them. */
  mapUsesVersion(id: string): number {
    const file = this.usesFile(id)
    return fs.existsSync(file) ? fs.statSync(file).mtimeMs : 0
  }

  private mapDocument(id: string): unknown {
    const file = this.usesFile(id)
    if (!fs.existsSync(file)) return { maps: [] }
    const document = readJson<unknown>(file, null)
    if (!document) throw new WorldError('Empty map document for ' + id)
    return document
  }

  private templateUses(id: string): WorldMapUse[] {
    return cleanMapUses(this.mapDocument(id))
  }

  private validateUses(id: string, uses: WorldMapUse[]): void {
    validateGeography(uses, this.entities(id, PLACE_TYPE_KEY, true, 'template'), this.templateType(id, REGION_TYPE_KEY))
  }

  validatePlaceVisit(id: string, visit: PlaceVisit): void {
    const uses = new Map(this.templateUses(id).map(use => [use.map, use]))
    const places = this.entities(id, PLACE_TYPE_KEY, true, 'template')
    if (!Object.hasOwn(places, visit.place) || !uses.has(visit.map)) {
      throw new WorldError('Unknown current Place or map: ' + visit.place + ' on ' + visit.map)
    }
    let child = visit.place
    let destination = visit.map
    for (let i = visit.returns.length - 1; i >= 0; i--) {
      const frame = visit.returns[i]
      const entry = uses.get(frame.map)?.entrances?.[child]
      if (!places[child] || !uses.has(destination) || !entry || entry.object !== frame.object ||
          !entry.doors.some(door => door.id === frame.door && door.destination === destination) || parentOf(places, child) !== frame.place) {
        throw new WorldError('Broken return path from ' + child + ' to ' + frame.map)
      }
      if (frame.place) child = frame.place
      destination = frame.map
    }
  }

  oldStand(id: string): Record<string, Record<string, Standing>> {
    return Object.fromEntries(this.templateUses(id).map((u) => [u.map, u.stand]))
  }

  geographyMaps(id: string): WorldMapUse[] {
    try {
      const { uses, errors } = readWorldMaps(this.mapDocument(id))
      if (errors.length) noteFailure(new WorldError(errors.join('\n')), 'maps', 'Incomplete geography for ' + id)
      return uses
    } catch (error) {
      if (isVaultLocked(error)) throw error
      noteFailure(error, 'maps', 'Cannot read geography for ' + id)
      return []
    }
  }

  atlasMaps(id: string) {
    const atlas = readWorldMaps(this.mapDocument(id))
    const play = this.play
    return { ...atlas, uses: atlas.uses.map(u => ({ ...u, stand: play ? play.stand(id, u.map) : {} })) }
  }

  mapUses(id: string): WorldMapUse[] {
    const play = this.play
    return this.templateUses(id).map((u) => ({ ...u, stand: play ? play.stand(id, u.map) : {} }))
  }

  saveMapUses(id: string, uses: WorldMapUse[]): WorldMapUse[] {
    const document = this.mapDocument(id)
    const rows = mapRows(document)
    const kept = new Map(cleanMapUses(document).map((use, index) => [use.map, { use, row: rows[index] }]))
    uses = validateMapWrite('Cannot save world maps for ' + id, () => {
      const clean = cleanMapUses({ maps: uses })
      for (const u of clean) validateMapContent(u.instance, kept.get(u.map)?.use.instance ?? null)
      this.validateUses(id, clean)
      return clean
    })
    const attachments = uses.map(use => {
      const prior = kept.get(use.map)
      return storedAttachment(use, prior?.row)
    })
    writeJson(this.usesFile(id), { ...(document as Record<string, unknown>), maps: attachments })
    const play = this.play
    if (play) for (const u of uses) if (JSON.stringify(u.stand) !== JSON.stringify(play.stand(id, u.map))) play.setStand(id, u.map, u.stand)
    this.touch(id)
    return this.mapUses(id)
  }

  saveMapUse(id: string, use: WorldMapUse, create?: AtlasCreationRecord): WorldMapUse {
    const document = this.mapDocument(id)
    const ids = attachedMapIds(document)
    const index = ids.indexOf(use.map)
    if (index < 0) throw new WorldError('Map is not attached: ' + use.map)
    const rows = mapRows(document)
    const [stored] = cleanMapUses({ maps: [rows[index]] })
    const by = currentActor().agentId
    const { clean, record } = validateMapWrite('Cannot save ' + use.map + ' in ' + id, () => {
      const [clean] = cleanMapUses({ maps: [use] })
      validateMapContent(clean.instance, stored.instance)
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
        validateMapGeography(clean, places, regions)
      } else {
        const neighbours = rows.flatMap((row, i) => i === index ? [] : [{
          map: ids[i], entrances: readGeography({ entrances: row.entrances }).entrances
        }])
        validateGeography([clean], places, regions, neighbours)
      }
      return { clean, record }
    })

    // Keep all other attachments and the template's standing exactly as stored.
    const maps = rows.slice()
    maps[index] = storedAttachment(clean, rows[index])
    const file = this.usesFile(id)
    const play = this.play
    const previousStand = play?.stand(id, use.map)
    const move = !!play && JSON.stringify(previousStand) !== JSON.stringify(clean.stand)
    writeJson(file, { ...(document as Record<string, unknown>), maps })
    try {
      if (play && move) play.setStand(id, use.map, clean.stand)
      if (create && record) {
        const records = this.templateType(id, create.type)
        writeJson(this.typeFile(id, create.type), { ...records, [create.key]: record })
      }
    } catch (error) {
      writeJson(file, document)
      if (play && move && previousStand) play.setStand(id, use.map, previousStand)
      throw error
    }
    this.touch(id)
    if (create) timeline.record({ kind: 'world', entry: [id, create.type, create.key].join('/'), action: 'made', by })
    return clean
  }

  useMap(id: string, mapId: string): WorldMapUse[] {
    const uses = this.mapUses(id)
    if (uses.some((u) => u.map === mapId)) return uses
    const targetMap = maps.get(mapId)
    if (!targetMap) throw notFound(new WorldError(`There is no map "${mapId}". find with kind map lists them.`))

    return this.saveMapUses(id, [
      ...uses,
      {
        map: mapId,
        instance: targetMap,
        templateHashes: templateHashes(targetMap),
        cellRegions: {},
        entrances: {},
        stand: {},
        triggers: [...(targetMap.triggers ?? [])]
      }
    ])
  }

  refreshMap(id: string, mapId: string, reset: boolean): WorldMapUse {
    const use = this.mapUses(id).find(u => u.map === mapId)
    if (!use) throw new WorldError('Map is not attached: ' + mapId)
    const template = maps.get(mapId)
    if (!template) throw notFound(new WorldError('Missing map template ' + mapId))
    const next = refreshTemplate(use, template, reset)
    return this.saveMapUse(id, next)
  }

  dropMap(id: string, mapId: string): WorldMapUse[] {
    const uses = this.mapUses(id)
    if (Object.keys(uses.find(u => u.map === mapId)?.entrances ?? {}).length) {
      throw new WorldError('Unbind the Place entrances on ' + mapId + ' before detaching it.')
    }
    return this.saveMapUses(id, uses.filter(u => u.map !== mapId))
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

  usingMap(mapId: string): WorldMeta[] {
    return this.list().filter((w) => attachedMapIds(this.mapDocument(w.id)).includes(mapId))
  }

  previewCells(map: MapData, spacing?: number): CellPreview {
    const stored = maps.get(map.id)
    if (!stored) throw notFound(new WorldError('Missing map ' + map.id))
    const subdivision = spacing === undefined && stored.subdivision && sameTerrain(stored, map)
      ? stored.subdivision
      : generateSubdivision(map, spacing)
    const before = new Set(stored.subdivision?.cells.map(c => c.id))
    const after = new Set(subdivision.cells.map(c => c.id))
    const removed = [...before].filter(id => !after.has(id))
    const added = [...after].filter(id => !before.has(id))
    const conflicts: CellPreview['conflicts'] = []
    return { subdivision, size: subdivisionSize(map), removed, added, conflicts }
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

