import fs from 'node:fs'
import path from 'node:path'
import { cleanComponents, type ComponentDef } from '@shared/game/core'
import { cleanInteractionPoints } from '@shared/game/core/params'
import { newObject, type ObjectLayerData } from '@shared/maps'
import { toId } from '@shared/ids'
import { mapObjectsStore } from '../../mapObjects/store'
import { maps } from '../../maps/store'
import { worlds } from '../../worlds/store'
import { gameDefs } from '../../../modules/game/store'
import type { ArchiveFileInput } from '../../portability/archive'
import { readBytes, readJson, removePath, writeJson } from '../../util/fs'
import { dataRoot } from '../../util/paths'
import { registerConversion } from '../registry'

const LEGACY_FILE = path.join(dataRoot, 'moduledata', 'game', 'game_being.json')
const MAP_OBJECTS_FILE = path.join(dataRoot, 'mapObjects.json')

interface LegacyBeingDef {
  id: string
  name: string
  notes: string
  image: string
  comps: ComponentDef[]
  interactionPoints: ComponentDef[]
}

interface LegacyPlacement {
  id: string
  template: string
  at: { x: number; y: number }
  crew: string[]
  interactionPoints: ComponentDef[]
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

function readLegacyDefs(): LegacyBeingDef[] {
  if (!fs.existsSync(LEGACY_FILE)) return []
  const raw = readJson<unknown[]>(LEGACY_FILE, [])
  if (!Array.isArray(raw)) return []
  const out: LegacyBeingDef[] = []
  for (const item of raw) {
    const rec = obj(item)
    const name = str(rec.name).trim()
    const id = toId(str(rec.id) || name)
    if (!id || !name) continue
    const values = obj(rec.values)
    const comps = cleanComponents(values.components)
    const interactionPoints = cleanInteractionPoints(values.interactionPoints)
    const vesselHull = str(obj(comps.find((c) => c.type === 'vessel')).hullImage)
    out.push({
      id,
      name,
      notes: str(rec.notes),
      image: str(values.image) || vesselHull,
      comps,
      interactionPoints
    })
  }
  return out
}

function parsePlacements(raw: unknown): LegacyPlacement[] {
  if (!Array.isArray(raw)) return []
  const out: LegacyPlacement[] = []
  for (const item of raw) {
    const rec = obj(item)
    const id = str(rec.id)
    const template = str(rec.template)
    const at = obj(rec.at)
    if (!id || !template) continue
    out.push({
      id,
      template,
      at: { x: Number(at.x) || 0, y: Number(at.y) || 0 },
      crew: Array.isArray(rec.crew) ? rec.crew.map(str) : [],
      interactionPoints: cleanInteractionPoints(rec.interactionPoints)
    })
  }
  return out
}

function findLegacyMapFiles(): { file: string; placements: LegacyPlacement[]; worldUse: boolean }[] {
  const hits: { file: string; placements: LegacyPlacement[]; worldUse: boolean }[] = []
  const mapsDir = path.join(dataRoot, 'maps')
  if (fs.existsSync(mapsDir)) {
    for (const entry of fs.readdirSync(mapsDir)) {
      if (!entry.endsWith('.json')) continue
      const file = path.join(mapsDir, entry)
      const raw = obj(readJson<unknown>(file, {}))
      const placements = parsePlacements(raw.beingPlacements)
      if (placements.length) hits.push({ file, placements, worldUse: false })
    }
  }
  const worldsDir = path.join(dataRoot, 'worlds')
  if (fs.existsSync(worldsDir)) {
    for (const worldId of fs.readdirSync(worldsDir)) {
      const file = path.join(worldsDir, worldId, 'maps.json')
      if (!fs.existsSync(file)) continue
      const raw = readJson<unknown>(file, [])
      const rows = Array.isArray(raw) ? raw : Object.values(obj(raw))
      const placements = rows.flatMap((row) => [
        ...parsePlacements(obj(row).beingPlacements),
        ...parsePlacements(obj(obj(row).instance).beingPlacements)
      ])
      if (placements.length) hits.push({ file, placements, worldUse: true })
    }
  }
  return hits
}

function placementToObject(p: LegacyPlacement, defs: Map<string, LegacyBeingDef>): ObjectLayerData {
  const def = defs.get(p.template)
  const o = newObject(def?.name ?? p.template, def?.image ?? '', { w: 64, h: 64 }, p.at)
  o.id = p.id
  o.collision = 'passable'
  if (def?.comps.length) o.comps = [...def.comps]
  const points = p.interactionPoints.length ? p.interactionPoints : def?.interactionPoints ?? []
  if (points.length) o.interactionPoints = [...points]
  if (p.crew.length) o.crew = [...p.crew]
  return o
}

function injectObjects(rawMap: Record<string, unknown>, placements: LegacyPlacement[], defs: Map<string, LegacyBeingDef>): void {
  const layers = Array.isArray(rawMap.layers) ? [...rawMap.layers] : []
  const existingIds = new Set(layers.map((l) => str(obj(l).id)))
  for (const p of placements) {
    if (existingIds.has(p.id)) continue
    layers.push(placementToObject(p, defs))
    existingIds.add(p.id)
  }
  rawMap.layers = layers
  delete rawMap.beingPlacements
}

registerConversion({
  id: 'being-templates-to-map-objects',
  domain: 'being-templates',
  title: 'Fold legacy Being templates into Map Objects',
  description:
    'Being templates have been consolidated into Map Objects. Existing Being templates are moved into mapObjects.json and legacy map placements become regular Map Object layers while preserving Vessel, Port, Locomotion, Interaction Points, and Crew.',
  inspect() {
    const defs = readLegacyDefs()
    const fileHits = findLegacyMapFiles()
    const hasFile = fs.existsSync(LEGACY_FILE)
    if (!hasFile && !defs.length && !fileHits.length) return null

    const affects: string[] = []
    if (defs.length) affects.push(`${defs.length} Being template(s) -> mapObjects.json (existing Map Object IDs preserved)`)
    if (fileHits.length) {
      const count = fileHits.reduce((n, h) => n + h.placements.length, 0)
      affects.push(`${count} legacy Being placement(s) across ${fileHits.length} map file(s) -> normal Map Object layers`)
    }
    if (hasFile) affects.push('Retires legacy moduledata/game/game_being.json after verification')
    return { affects }
  },
  collectBackup() {
    const out: ArchiveFileInput[] = []
    const push = (file: string, rel: string) => {
      if (!fs.existsSync(file)) return
      const data = readBytes(file)
      if (data) out.push({ name: rel, data })
    }
    push(LEGACY_FILE, 'moduledata/game/game_being.json')
    push(MAP_OBJECTS_FILE, 'mapObjects.json')
    for (const hit of findLegacyMapFiles()) {
      const rel = path.relative(dataRoot, hit.file).replace(/\\/g, '/')
      push(hit.file, rel)
    }
    return out
  },
  apply() {
    const defs = readLegacyDefs()
    const defById = new Map(defs.map((d) => [d.id, d]))
    const existing = new Set(mapObjectsStore.list().map((o) => o.id))
    const writtenIds: string[] = []

    for (const def of defs) {
      if (existing.has(def.id)) continue
      const saved = mapObjectsStore.save({
        id: def.id,
        name: def.name,
        image: def.image,
        size: { w: 64, h: 64 },
        collision: 'passable',
        comps: def.comps,
        description: def.notes,
        tags: []
      })
      writtenIds.push(saved.id)
      existing.add(saved.id)
    }

    const fileHits = findLegacyMapFiles()
    let convertedPlacements = 0
    for (const hit of fileHits) {
      if (!hit.worldUse) {
        const raw = obj(readJson<unknown>(hit.file, {}))
        const placements = parsePlacements(raw.beingPlacements)
        injectObjects(raw, placements, defById)
        writeJson(hit.file, raw)
        convertedPlacements += placements.length
      } else {
        const raw = readJson<unknown>(hit.file, [])
        if (Array.isArray(raw)) {
          for (const row of raw) {
            const rec = obj(row)
            const instance = obj(rec.instance)
            const excluded = new Set(Array.isArray(rec.excludedBeings) ? rec.excludedBeings.map(str) : [])
            const merged = new Map<string, LegacyPlacement>()
            for (const p of parsePlacements(instance.beingPlacements)) merged.set(p.id, p)
            for (const id of excluded) merged.delete(id)
            for (const p of parsePlacements(rec.beingPlacements)) merged.set(p.id, p)
            const list = [...merged.values()]
            if (list.length) {
              injectObjects(instance, list, defById)
              rec.instance = instance
              convertedPlacements += list.length
            }
            delete rec.beingPlacements
            delete rec.excludedBeings
          }
          writeJson(hit.file, raw)
        }
      }
    }

    const verified = new Set(mapObjectsStore.list().map((o) => o.id))
    for (const id of writtenIds) {
      if (!verified.has(id)) throw new Error(`Verification failed: converted Map Object "${id}" was not found on disk.`)
    }

    if (fs.existsSync(LEGACY_FILE)) removePath(LEGACY_FILE)

    mapObjectsStore.emit('changed')
    gameDefs.emit('changed')
    maps.emit('changed')
    worlds.emit('changed')

    return {
      summary: `Converted ${writtenIds.length} Being template(s) into Map Objects and ${convertedPlacements} map placement(s) into Map Object layers.`
    }
  }
})
