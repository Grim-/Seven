import fs from 'node:fs'
import path from 'node:path'
import { cleanComponents, type ComponentDef } from '@shared/game/core'
import { RUN_STORYBOARD } from '@shared/game/components/action/storedPiece'
import {
  convertEventOutcomeEffectsToGraph,
  convertTriggerActionToGraph
} from '@shared/game/storyboardConverters'
import { cleanStoryboard, type Storyboard } from '@shared/game/storyboards'
import { cleanStoredTriggerAction, triggerActionEffects, type StoredTriggerAction } from '../trees/legacyTriggerActions'
import { OLD_RUN_STORYBOARD } from '../trees/runStoryboard'
import { toId } from '@shared/ids'
import type { ArchiveFileInput } from '../../portability/archive'
import { readBytes, readJson, removePath, writeJson } from '../../util/fs'
import { dataRoot } from '../../util/paths'
import { worldEvents } from '../../worlds/events'
import { worlds } from '../../worlds/store'
import { storyboards } from '../../worlds/storyboards'
import { registerConversion } from '../registry'

const LEGACY_TRIGGER_ACTIONS_FILE = path.join(dataRoot, 'triggerActions.json')
const GAME_DEFS_DIR = path.join(dataRoot, 'moduledata', 'game')

interface LegacyWorldEventsFile {
  worldId: string
  filePath: string
  rawEvents: Record<string, unknown>[]
  outcomesToConvert: number
}

interface LegacyWorldManifestFile {
  worldId: string
  filePath: string
  rawManifest: Record<string, unknown>
  openingActionIds: string[]
}

interface LegacySnapshot {
  hasTriggerFile: boolean
  triggerActions: StoredTriggerAction[]
  worldEventsFiles: LegacyWorldEventsFile[]
  worldManifests: LegacyWorldManifestFile[]
}

const isRecord = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v)

function outcomeHasLegacyFields(o: Record<string, unknown>): boolean {
  const effs = Array.isArray(o.effects) ? o.effects : []
  const ids = Array.isArray(o.triggerActionIds) ? o.triggerActionIds.filter((x) => typeof x === 'string' && x.trim()) : []
  return effs.length > 0 || ids.length > 0
}

function scanLegacy(): LegacySnapshot | null {
  const hasTriggerFile = fs.existsSync(LEGACY_TRIGGER_ACTIONS_FILE)
  const triggerActions: StoredTriggerAction[] = hasTriggerFile
    ? (() => {
        const raw = readJson<unknown>(LEGACY_TRIGGER_ACTIONS_FILE, [])
        return Array.isArray(raw)
          ? raw.map(cleanStoredTriggerAction).filter((a): a is StoredTriggerAction => a !== null)
          : []
      })()
    : []

  const worldEventsFiles: LegacyWorldEventsFile[] = []
  const worldManifests: LegacyWorldManifestFile[] = []

  for (const w of worlds.list()) {
    const eventsPath = worldEvents.fileFor(w.id)
    if (fs.existsSync(eventsPath)) {
      const raw = readJson<unknown>(eventsPath, [])
      if (Array.isArray(raw)) {
        const rawEvents = raw.filter(isRecord)
        let outcomesToConvert = 0
        for (const ev of rawEvents) {
          const outcomes = Array.isArray(ev.outcomes) ? ev.outcomes.filter(isRecord) : []
          for (const o of outcomes) {
            if (outcomeHasLegacyFields(o)) outcomesToConvert += 1
          }
        }
        if (outcomesToConvert > 0) {
          worldEventsFiles.push({ worldId: w.id, filePath: eventsPath, rawEvents, outcomesToConvert })
        }
      }
    }

    const manifestPath = path.join(worlds.folder(w.id), 'manifest.json')
    if (fs.existsSync(manifestPath)) {
      const rawManifest = readJson<unknown>(manifestPath, null)
      if (isRecord(rawManifest) && isRecord(rawManifest.launch)) {
        const rawIds = rawManifest.launch.openingActionIds
        if (Array.isArray(rawIds)) {
          const openingActionIds = rawIds.filter((x): x is string => typeof x === 'string' && Boolean(x.trim())).map((x) => x.trim())
          worldManifests.push({ worldId: w.id, filePath: manifestPath, rawManifest, openingActionIds })
        }
      }
    }
  }

  if (!hasTriggerFile && worldEventsFiles.length === 0 && worldManifests.length === 0) return null
  return { hasTriggerFile, triggerActions, worldEventsFiles, worldManifests }
}

function planTriggerActionBoards(actions: StoredTriggerAction[]): { boards: Storyboard[]; idMap: Map<string, string> } {
  const taken = new Set<string>(storyboards.list('').map((b) => b.id))
  const idMap = new Map<string, string>()
  const boards: Storyboard[] = []

  for (const act of actions) {
    const desired = toId(act.id || act.name) || 'trigger'
    const finalId = taken.has(desired) ? storyboards.freeId('', desired, taken) : desired
    taken.add(finalId)
    idMap.set(act.id, finalId)
    boards.push(convertTriggerActionToGraph(act, triggerActionEffects(act), finalId))
  }

  return { boards, idMap }
}

function rewriteComponentRefs(node: unknown, idMap: ReadonlyMap<string, string>): boolean {
  let changed = false
  if (Array.isArray(node)) {
    for (const item of node) {
      if (rewriteComponentRefs(item, idMap)) changed = true
    }
    return changed
  }
  if (!isRecord(node)) return false
  if ((node.type === OLD_RUN_STORYBOARD || node.type === RUN_STORYBOARD) && typeof node.action === 'string') {
    const mapped = idMap.get(node.action)
    if (mapped && mapped !== node.action) {
      node.action = mapped
      changed = true
    }
    if (node.type !== RUN_STORYBOARD) {
      node.type = RUN_STORYBOARD
      changed = true
    }
  }
  for (const val of Object.values(node)) {
    if (rewriteComponentRefs(val, idMap)) changed = true
  }
  return changed
}

function listGameDefFiles(): string[] {
  if (!fs.existsSync(GAME_DEFS_DIR)) return []
  return fs
    .readdirSync(GAME_DEFS_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => path.join(GAME_DEFS_DIR, f))
}

registerConversion({
  id: 'trigger-actions-and-outcomes-to-storyboards',
  domain: 'trigger-actions-storyboards',
  title: 'Convert Trigger Actions & Event Outcome Effects into Storyboards',
  description:
    'Trigger Actions and World Event outcome effect lists are now unified into Storyboards so all reusable triggers, world openings, and meta-event fallouts share one editor and runner.',
  inspect() {
    const snap = scanLegacy()
    if (!snap) return null
    const affects: string[] = []
    if (snap.triggerActions.length > 0) {
      affects.push(
        `${snap.triggerActions.length} Trigger ${snap.triggerActions.length === 1 ? 'Action' : 'Actions'} → Storyboards (data/storyboards/*.json)`
      )
    } else if (snap.hasTriggerFile) {
      affects.push('Retires empty legacy data/triggerActions.json')
    }
    const totalOutcomes = snap.worldEventsFiles.reduce((s, f) => s + f.outcomesToConvert, 0)
    if (totalOutcomes > 0) {
      affects.push(
        `${totalOutcomes} World Event ${totalOutcomes === 1 ? 'outcome' : 'outcomes'} across ${snap.worldEventsFiles.length} ${snap.worldEventsFiles.length === 1 ? 'world' : 'worlds'} → Outcome Storyboards`
      )
    }
    if (snap.worldManifests.length > 0) {
      affects.push(
        `${snap.worldManifests.length} World Opening ${snap.worldManifests.length === 1 ? 'manifest' : 'manifests'} → openingStoryboardIds`
      )
    }
    if (snap.hasTriggerFile) {
      affects.push('Retires legacy data/triggerActions.json once verified')
    }
    return { affects }
  },
  collectBackup() {
    const snap = scanLegacy()
    if (!snap) return []
    const files: ArchiveFileInput[] = []
    if (snap.hasTriggerFile && fs.existsSync(LEGACY_TRIGGER_ACTIONS_FILE)) {
      files.push({ name: 'triggerActions.json', data: readBytes(LEGACY_TRIGGER_ACTIONS_FILE) })
    }
    for (const wf of snap.worldEventsFiles) {
      files.push({ name: `worlds/${wf.worldId}/events.json`, data: readBytes(wf.filePath) })
    }
    for (const wm of snap.worldManifests) {
      files.push({ name: `worlds/${wm.worldId}/manifest.json`, data: readBytes(wm.filePath) })
    }
    for (const gf of listGameDefFiles()) {
      files.push({ name: `moduledata/game/${path.basename(gf)}`, data: readBytes(gf) })
    }
    return files
  },
  apply() {
    const snap = scanLegacy()
    if (!snap) return

    const { boards, idMap } = planTriggerActionBoards(snap.triggerActions)
    for (const board of boards) {
      storyboards.save('', board)
    }

    for (const board of boards) {
      if (!storyboards.get('', board.id)) {
        throw new Error(`Verification failed for converted storyboard "${board.id}".`)
      }
    }

    let outcomesConverted = 0
    for (const wf of snap.worldEventsFiles) {
      const updatedEvents = wf.rawEvents.map((ev) => {
        const rawOutcomes = Array.isArray(ev.outcomes) ? ev.outcomes : []
        const nextOutcomes = rawOutcomes.map((rawO, idx) => {
          if (!isRecord(rawO) || !outcomeHasLegacyFields(rawO)) return rawO
          const effects: ComponentDef[] = cleanComponents(rawO.effects)
          const triggerActionIds = Array.isArray(rawO.triggerActionIds)
            ? rawO.triggerActionIds.filter((x): x is string => typeof x === 'string' && Boolean(x.trim())).map((x) => x.trim())
            : []
          const existingGraph = rawO.graph ? cleanStoryboard(rawO.graph, wf.worldId, `outcome_${idx + 1}`) : null
          const outcomeId = typeof rawO.id === 'string' && rawO.id.trim() ? rawO.id.trim() : `outcome_${idx + 1}`
          const outcomeLabel = typeof rawO.label === 'string' ? rawO.label : `Outcome ${idx + 1}`
          const nextGraph = convertEventOutcomeEffectsToGraph({
            worldId: wf.worldId,
            outcomeId,
            outcomeLabel,
            effects,
            triggerActionIds,
            existingGraph,
            idMap
          })
          outcomesConverted += 1
          const { effects: _oldEff, triggerActionIds: _oldIds, ...rest } = rawO
          return { ...rest, graph: nextGraph }
        })
        return { ...ev, outcomes: nextOutcomes }
      })
      writeJson(wf.filePath, updatedEvents)
      const verified = readJson<unknown>(wf.filePath, null)
      if (!Array.isArray(verified)) {
        throw new Error(`Verification failed for worlds/${wf.worldId}/events.json.`)
      }
    }

    for (const wm of snap.worldManifests) {
      const launch = isRecord(wm.rawManifest.launch) ? { ...wm.rawManifest.launch } : {}
      const existingOpening = Array.isArray(launch.openingStoryboardIds)
        ? launch.openingStoryboardIds.filter((x): x is string => typeof x === 'string' && Boolean(x.trim()))
        : []
      const mappedOpening = wm.openingActionIds.map((id) => idMap.get(id) ?? id)
      const merged = [...new Set([...existingOpening, ...mappedOpening])]
      const { openingActionIds: _old, ...restLaunch } = launch
      writeJson(wm.filePath, {
        ...wm.rawManifest,
        launch: { ...restLaunch, openingStoryboardIds: merged }
      })
      const verified = readJson<unknown>(wm.filePath, null)
      if (!isRecord(verified)) {
        throw new Error(`Verification failed for worlds/${wm.worldId}/manifest.json.`)
      }
    }

    const hasRenames = [...idMap.entries()].some(([oldId, nextId]) => oldId !== nextId)
    if (hasRenames) {
      for (const gf of listGameDefFiles()) {
        const raw = readJson<unknown>(gf, null)
        if (raw && rewriteComponentRefs(raw, idMap)) {
          writeJson(gf, raw)
        }
      }
    }

    if (snap.hasTriggerFile && fs.existsSync(LEGACY_TRIGGER_ACTIONS_FILE)) {
      removePath(LEGACY_TRIGGER_ACTIONS_FILE)
    }

    storyboards.emit('changed', '')
    worldEvents.emit('changed')
    worlds.emit('changed')

    const parts: string[] = []
    if (boards.length) parts.push(`${boards.length} Trigger ${boards.length === 1 ? 'Action' : 'Actions'}`)
    if (outcomesConverted) parts.push(`${outcomesConverted} Event ${outcomesConverted === 1 ? 'Outcome' : 'Outcomes'}`)
    if (snap.worldManifests.length) parts.push(`${snap.worldManifests.length} World Opening ${snap.worldManifests.length === 1 ? 'manifest' : 'manifests'}`)
    return {
      summary: parts.length ? `Converted ${parts.join(', ')} into Storyboards.` : 'Retired empty legacy triggerActions.json.'
    }
  }
})
