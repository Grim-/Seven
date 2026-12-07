import fs from 'node:fs'
import path from 'node:path'
import { parseActions, type Action } from '@shared/actions'
import { parseDecisions, type Decision } from '@shared/decisions'
import {
  convertActionToStoryboard,
  convertDecisionToStoryboard
} from '@shared/game/storyboardConverters'
import type { Storyboard, StoryEdge, StoryNode, StoryScrollChoice } from '@shared/game/storyboards'
import { toId } from '@shared/ids'
import { NO_ROLL } from '@shared/storyRolls'
import { mapObjectsStore } from '../../mapObjects/store'
import { maps } from '../../maps/store'
import type { ArchiveFileInput } from '../../portability/archive'
import { readBytes, readJson, writeJson } from '../../util/fs'
import { dataRoot } from '../../util/paths'
import { worlds } from '../../worlds/store'
import { storyboards } from '../../worlds/storyboards'
import { registerConversion } from '../registry'

const MAPS_DIR = path.join(dataRoot, 'maps')
const MAP_OBJECTS_FILE = path.join(dataRoot, 'mapObjects.json')

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

function hasLegacyPlayText(obj: Record<string, unknown>, aKey = 'actions', dKey = 'decisions'): boolean {
  return Boolean(str(obj[aKey]) || str(obj[dKey]))
}

function convertActionOrDecisionList(opts: {
  id: string
  worldId: string
  title: string
  actionsText: string
  decisionsText: string
  placeKey?: string
}): Storyboard | null {
  const { id, worldId, title, actionsText, decisionsText, placeKey } = opts
  const actions: Action[] = actionsText ? parseActions(actionsText) : []
  const decisions: Decision[] = decisionsText ? parseDecisions(decisionsText) : []
  const subBoards: { label: string; board: Storyboard }[] = []

  actions.forEach((a, i) => {
    const sb = convertActionToStoryboard({
      id: `${id}_act_${i + 1}`,
      name: a.attempt || `Action ${i + 1}`,
      action: a,
      tags: []
    })
    subBoards.push({ label: a.attempt || `Action ${i + 1}`, board: sb })
  })

  decisions.forEach((d, i) => {
    const sb = convertDecisionToStoryboard({
      id: `${id}_dec_${i + 1}`,
      name: d.question || `Decision ${i + 1}`,
      mode: d.decider === 'die' ? 'roll' : 'pick',
      die: Math.max(2, d.options.length || 6),
      count: Math.max(1, d.options.length),
      roller: 'player',
      prompt: d.question || '',
      options: d.options.map((o) => ({ text: o.text, roll: NO_ROLL, action: o.action ?? null })),
      tags: []
    })
    subBoards.push({ label: d.question || `Decision ${i + 1}`, board: sb })
  })

  if (subBoards.length === 0) {
    const fallbackLines = [...actionsText.split(/\r?\n/), ...decisionsText.split(/\r?\n/)]
      .map((l) => l.replace(/^\s*[-*•]\s*/, '').trim())
      .filter(Boolean)
    if (!fallbackLines.length) return null
    return {
      id,
      worldId,
      title,
      description: '',
      presentation: 'inline',
      trigger: placeKey ? { on: 'manual', once: false, refId: placeKey } : { on: 'manual', once: false },
      entryNodeId: 'hub_1',
      nodes: [
        {
          id: 'hub_1',
          kind: 'story_scroll',
          title,
          x: 120,
          y: 140,
          data: {
            text: title,
            allowDmImprov: true,
            choices: fallbackLines.map((line, i) => ({ id: `c_${i + 1}`, label: line.slice(0, 80), outcomeText: line }))
          }
        }
      ],
      edges: [],
      updatedAt: Date.now()
    }
  }

  if (subBoards.length === 1) {
    const only = subBoards[0].board
    return {
      ...only,
      id,
      worldId,
      title: title || only.title,
      presentation: 'inline',
      trigger: placeKey ? { on: 'manual', once: false, refId: placeKey } : { on: 'manual', once: false },
      updatedAt: Date.now()
    }
  }

  // Merge multiple converted items behind a single hub story_scroll node
  const choices: StoryScrollChoice[] = []
  const nodes: StoryNode[] = []
  const edges: StoryEdge[] = []

  subBoards.forEach((entry, idx) => {
    const choiceId = `opt_${idx + 1}`
    const prefix = `b${idx + 1}_`
    choices.push({ id: choiceId, label: entry.label.slice(0, 80) })
    const yOffset = idx * 320
    for (const n of entry.board.nodes) {
      nodes.push({ ...n, id: `${prefix}${n.id}`, x: n.x + 380, y: n.y + yOffset })
    }
    for (const e of entry.board.edges) {
      edges.push({
        ...e,
        id: `${prefix}${e.id}_${edges.length + 1}`,
        fromNodeId: `${prefix}${e.fromNodeId}`,
        toNodeId: `${prefix}${e.toNodeId}`
      })
    }
    const targetEntry = `${prefix}${entry.board.entryNodeId || entry.board.nodes[0]?.id}`
    if (entry.board.nodes.length > 0) {
      edges.push({ id: `hub_e_${idx + 1}`, fromNodeId: 'hub_root', fromPort: choiceId, toNodeId: targetEntry })
    }
  })

  nodes.unshift({
    id: 'hub_root',
    kind: 'story_scroll',
    title,
    x: 60,
    y: 140,
    data: { text: title, allowDmImprov: true, choices }
  })

  return {
    id,
    worldId,
    title,
    description: '',
    presentation: 'inline',
    trigger: placeKey ? { on: 'manual', once: false, refId: placeKey } : { on: 'manual', once: false },
    entryNodeId: 'hub_root',
    nodes,
    edges,
    updatedAt: Date.now()
  }
}

function countLegacyObjectLayers(layers: unknown): number {
  if (!Array.isArray(layers)) return 0
  let count = 0
  for (const raw of layers) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue
    const l = raw as Record<string, unknown>
    if (l.kind === 'group') count += countLegacyObjectLayers(l.layers)
    else if (l.kind === 'object' && hasLegacyPlayText(l)) count++
  }
  return count
}

function convertObjectLayers(layers: unknown): unknown[] {
  if (!Array.isArray(layers)) return []
  return layers.map((raw) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw
    const l = raw as Record<string, unknown>
    if (l.kind === 'group') return { ...l, layers: convertObjectLayers(l.layers) }
    if (l.kind !== 'object') return l
    if (!hasLegacyPlayText(l) && !('actions' in l) && !('decisions' in l)) return l

    const { actions: rawA, decisions: rawD, ...rest } = l
    const aText = str(rawA)
    const dText = str(rawD)
    const id = str(l.id) || crypto.randomUUID()
    const name = str(l.name) || 'Prop'
    const graph =
      !l.graph && (aText || dText)
        ? convertActionOrDecisionList({
            id: `prop_${toId(id) || '1'}`,
            worldId: '',
            title: name,
            actionsText: aText,
            decisionsText: dText
          })
        : (l.graph ?? null)
    return { ...rest, ...(graph ? { graph } : {}) }
  })
}

interface LegacyScan {
  mapFiles: { filePath: string; name: string; count: number; raw: Record<string, unknown> }[]
  mapObjectsCount: number
  rawMapObjects: unknown[]
  placeFiles: { worldId: string; filePath: string; count: number; raw: Record<string, Record<string, unknown>> }[]
}

function scanLegacyInlinePlay(): LegacyScan | null {
  const mapFiles: LegacyScan['mapFiles'] = []
  if (fs.existsSync(MAPS_DIR)) {
    for (const file of fs.readdirSync(MAPS_DIR).filter((f) => f.endsWith('.json'))) {
      const filePath = path.join(MAPS_DIR, file)
      const raw = readJson<unknown>(filePath, null)
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue
      const doc = raw as Record<string, unknown>
      const count = countLegacyObjectLayers(doc.layers)
      if (count > 0) mapFiles.push({ filePath, name: file, count, raw: doc })
    }
  }

  let mapObjectsCount = 0
  let rawMapObjects: unknown[] = []
  if (fs.existsSync(MAP_OBJECTS_FILE)) {
    const raw = readJson<unknown>(MAP_OBJECTS_FILE, [])
    if (Array.isArray(raw)) {
      rawMapObjects = raw
      for (const item of raw) {
        if (item && typeof item === 'object' && !Array.isArray(item) && hasLegacyPlayText(item as Record<string, unknown>)) {
          mapObjectsCount++
        }
      }
    }
  }

  const placeFiles: LegacyScan['placeFiles'] = []
  for (const w of worlds.list()) {
    const filePath = path.join(worlds.folder(w.id), 'place.json')
    if (!fs.existsSync(filePath)) continue
    const raw = readJson<unknown>(filePath, null)
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue
    const recMap = raw as Record<string, Record<string, unknown>>
    let count = 0
    for (const rec of Object.values(recMap)) {
      if (rec && typeof rec === 'object' && hasLegacyPlayText(rec, 'Actions', 'Decisions')) count++
    }
    if (count > 0) placeFiles.push({ worldId: w.id, filePath, count, raw: recMap })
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
      const nextLayers = convertObjectLayers(mf.raw.layers)
      const nextSpawners = Array.isArray(mf.raw.spawners)
        ? mf.raw.spawners.map((s) => {
            if (!s || typeof s !== 'object' || Array.isArray(s)) return s
            const { actions: _a, decisions: _d, ...rest } = s as Record<string, unknown>
            return rest
          })
        : mf.raw.spawners
      writeJson(mf.filePath, { ...mf.raw, layers: nextLayers, ...(nextSpawners !== undefined ? { spawners: nextSpawners } : {}) })
      const verify = readJson<Record<string, unknown> | null>(mf.filePath, null)
      if (!verify || countLegacyObjectLayers(verify.layers) > 0) {
        throw new Error(`Verification failed: legacy prop play text remains in ${mf.filePath}`)
      }
    }

    if (scan.mapObjectsCount > 0) {
      const nextList = scan.rawMapObjects.map((item) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return item
        const o = item as Record<string, unknown>
        if (!hasLegacyPlayText(o)) return o
        const { actions: rawA, decisions: rawD, ...rest } = o
        const id = str(o.id) || toId(str(o.name)) || 'obj'
        const graph =
          !o.graph
            ? convertActionOrDecisionList({
                id: `obj_${id}`,
                worldId: '',
                title: str(o.name) || id,
                actionsText: str(rawA),
                decisionsText: str(rawD)
              })
            : o.graph
        return { ...rest, ...(graph ? { graph } : {}) }
      })
      writeJson(MAP_OBJECTS_FILE, nextList)
      const verify = readJson<unknown[]>(MAP_OBJECTS_FILE, [])
      if (verify.some((i) => i && typeof i === 'object' && hasLegacyPlayText(i as Record<string, unknown>))) {
        throw new Error(`Verification failed: legacy map object play text remains in ${MAP_OBJECTS_FILE}`)
      }
    }

    for (const pf of scan.placeFiles) {
      const nextPlaces: Record<string, Record<string, unknown>> = {}
      const writtenBoardIds: string[] = []
      for (const [placeKey, rec] of Object.entries(pf.raw)) {
        if (!rec || typeof rec !== 'object' || !hasLegacyPlayText(rec, 'Actions', 'Decisions')) {
          nextPlaces[placeKey] = rec
          continue
        }
        const aText = str(rec.Actions)
        const dText = str(rec.Decisions)
        const placeName = str(rec.Name) || placeKey
        const baseId = `place_${toId(placeKey) || '1'}`
        const freeBoardId = storyboards.freeId(pf.worldId, baseId)
        const board = convertActionOrDecisionList({
          id: freeBoardId,
          worldId: pf.worldId,
          title: `${placeName} — Interactions`,
          actionsText: aText,
          decisionsText: dText,
          placeKey
        })
        if (board) {
          storyboards.save(pf.worldId, board)
          writtenBoardIds.push(board.id)
        }
        const { Actions: _a, Decisions: _d, ...rest } = rec
        nextPlaces[placeKey] = rest
      }

      for (const bid of writtenBoardIds) {
        if (!storyboards.get(pf.worldId, bid)) {
          throw new Error(`Verification failed for converted place storyboard "${bid}" in world "${pf.worldId}"`)
        }
      }

      writeJson(pf.filePath, nextPlaces)
      const verify = readJson<Record<string, Record<string, unknown>>>(pf.filePath, {})
      if (Object.values(verify).some((r) => r && hasLegacyPlayText(r, 'Actions', 'Decisions'))) {
        throw new Error(`Verification failed: legacy place Actions/Decisions remain in ${pf.filePath}`)
      }
    }

    maps.emit('changed')
    mapObjectsStore.emit('changed')
    storyboards.emit('changed')
    worlds.emit('changed')
  }
})
