import fs from 'node:fs'
import path from 'node:path'
import { toId } from '@shared/ids'
import { mapObjectsStore } from '../../mapObjects/store'
import { maps } from '../../maps/store'
import type { ArchiveFileInput } from '../../portability/archive'
import { readBytes, readJson, writeJson } from '../../util/fs'
import { dataRoot } from '../../util/paths'
import { worlds } from '../../worlds/store'
import { storyboards } from '../../worlds/storyboards'
import { registerConversion } from '../registry'
import { convertPlayText, hasPlayText, playTextBoard } from '../trees/inlinePlay'
import { isNode, type Node } from '../trees/pieceLists'

const MAPS_DIR = path.join(dataRoot, 'maps')
const MAP_OBJECTS_FILE = path.join(dataRoot, 'mapObjects.json')

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

interface LegacyScan {
  mapFiles: { filePath: string; name: string; count: number; raw: Node }[]
  mapObjectsCount: number
  rawMapObjects: unknown[]
  placeFiles: { worldId: string; filePath: string; count: number; raw: Record<string, Node> }[]
}

function scanLegacyInlinePlay(): LegacyScan | null {
  const mapFiles: LegacyScan['mapFiles'] = []
  if (fs.existsSync(MAPS_DIR)) {
    for (const file of fs.readdirSync(MAPS_DIR).filter((f) => f.endsWith('.json'))) {
      const filePath = path.join(MAPS_DIR, file)
      const raw = readJson<unknown>(filePath, null)
      if (!isNode(raw)) continue
      const { count } = convertPlayText(raw.layers)
      if (count > 0) mapFiles.push({ filePath, name: file, count, raw })
    }
  }

  const stored = fs.existsSync(MAP_OBJECTS_FILE) ? readJson<unknown>(MAP_OBJECTS_FILE, []) : []
  const rawMapObjects = Array.isArray(stored) ? stored : []
  const mapObjectsCount = rawMapObjects.filter((o) => isNode(o) && hasPlayText(o)).length

  const placeFiles: LegacyScan['placeFiles'] = []
  for (const w of worlds.list()) {
    const filePath = path.join(worlds.folder(w.id), 'place.json')
    if (!fs.existsSync(filePath)) continue
    const raw = readJson<unknown>(filePath, null)
    if (!isNode(raw)) continue
    const count = Object.values(raw).filter((rec) => isNode(rec) && hasPlayText(rec, 'Actions', 'Decisions')).length
    if (count > 0) placeFiles.push({ worldId: w.id, filePath, count, raw: raw as Record<string, Node> })
  }

  if (!mapFiles.length && mapObjectsCount === 0 && !placeFiles.length) return null
  return { mapFiles, mapObjectsCount, rawMapObjects, placeFiles }
}

registerConversion({
  id: 'inline-play-to-storyboards-v1',
  domain: 'inline-play-storyboards',
  title: 'Upgrade Prop & Place Actions/Decisions to Storyboards',
  description:
    'Legacy inline Actions and Decisions on Map Props, Library Map Objects, and World Places are unified into Storyboards. This one-time upgrade migrates them safely with a pre-conversion backup.',
  inspect() {
    const scan = scanLegacyInlinePlay()
    if (!scan) return null
    const affects: string[] = []
    if (scan.mapFiles.length) {
      const totalProps = scan.mapFiles.reduce((s, f) => s + f.count, 0)
      affects.push(`${totalProps} Map Prop${totalProps === 1 ? '' : 's'} across ${scan.mapFiles.length} map${scan.mapFiles.length === 1 ? '' : 's'} → inline Storyboards`)
    }
    if (scan.mapObjectsCount > 0) {
      affects.push(`${scan.mapObjectsCount} Library Map Object${scan.mapObjectsCount === 1 ? '' : 's'} (data/mapObjects.json) → inline Storyboards`)
    }
    if (scan.placeFiles.length) {
      const totalPlaces = scan.placeFiles.reduce((s, f) => s + f.count, 0)
      affects.push(`${totalPlaces} World Place${totalPlaces === 1 ? '' : 's'} across ${scan.placeFiles.length} world${scan.placeFiles.length === 1 ? '' : 's'} → World Storyboards`)
    }
    return { affects }
  },
  collectBackup() {
    const scan = scanLegacyInlinePlay()
    if (!scan) return []
    const files: ArchiveFileInput[] = []
    for (const mf of scan.mapFiles) {
      files.push({ name: `maps/${mf.name}`, data: readBytes(mf.filePath) })
    }
    if (scan.mapObjectsCount > 0 && fs.existsSync(MAP_OBJECTS_FILE)) {
      files.push({ name: 'mapObjects.json', data: readBytes(MAP_OBJECTS_FILE) })
    }
    for (const pf of scan.placeFiles) {
      files.push({ name: `worlds/${pf.worldId}/place.json`, data: readBytes(pf.filePath) })
    }
    return files
  },
  apply() {
    const scan = scanLegacyInlinePlay()
    if (!scan) return

    for (const mf of scan.mapFiles) {
      writeJson(mf.filePath, { ...mf.raw, layers: convertPlayText(mf.raw.layers).value })
      const verify = readJson<Node | null>(mf.filePath, null)
      if (!verify || convertPlayText(verify.layers).count > 0) {
        throw new Error(`Verification failed: legacy prop play text remains in ${mf.filePath}`)
      }
    }

    if (scan.mapObjectsCount > 0) {
      const nextList = scan.rawMapObjects.map((item) => {
        if (!isNode(item) || !hasPlayText(item)) return item
        const { actions, decisions, ...rest } = item
        const id = str(item.id) || toId(str(item.name)) || 'obj'
        const graph = item.graph ?? playTextBoard({ id: `obj_${id}`, worldId: '', title: str(item.name) || id, actionsText: str(actions), decisionsText: str(decisions) })
        return { ...rest, ...(graph ? { graph } : {}) }
      })
      writeJson(MAP_OBJECTS_FILE, nextList)
      const verify = readJson<unknown[]>(MAP_OBJECTS_FILE, [])
      if (verify.some((i) => isNode(i) && hasPlayText(i))) {
        throw new Error(`Verification failed: legacy map object play text remains in ${MAP_OBJECTS_FILE}`)
      }
    }

    for (const pf of scan.placeFiles) {
      const nextPlaces: Record<string, Node> = {}
      const writtenBoardIds: string[] = []
      for (const [placeKey, rec] of Object.entries(pf.raw)) {
        if (!isNode(rec) || !hasPlayText(rec, 'Actions', 'Decisions')) {
          nextPlaces[placeKey] = rec
          continue
        }
        const { Actions, Decisions, ...rest } = rec
        const board = playTextBoard({
          id: storyboards.freeId(pf.worldId, `place_${toId(placeKey) || '1'}`),
          worldId: pf.worldId,
          title: `${str(rec.Name) || placeKey} — Interactions`,
          actionsText: str(Actions),
          decisionsText: str(Decisions),
          placeKey
        })
        if (board) {
          storyboards.save(pf.worldId, board)
          writtenBoardIds.push(board.id)
        }
        nextPlaces[placeKey] = rest
      }

      for (const bid of writtenBoardIds) {
        if (!storyboards.get(pf.worldId, bid)) {
          throw new Error(`Verification failed for converted place storyboard "${bid}" in world "${pf.worldId}"`)
        }
      }

      writeJson(pf.filePath, nextPlaces)
      const verify = readJson<Record<string, Node>>(pf.filePath, {})
      if (Object.values(verify).some((r) => isNode(r) && hasPlayText(r, 'Actions', 'Decisions'))) {
        throw new Error(`Verification failed: legacy place Actions/Decisions remain in ${pf.filePath}`)
      }
    }

    maps.emit('changed')
    mapObjectsStore.emit('changed')
    storyboards.emit('changed')
    worlds.emit('changed')
  }
})
