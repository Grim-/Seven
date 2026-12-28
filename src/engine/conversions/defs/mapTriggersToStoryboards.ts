import fs from 'node:fs'
import path from 'node:path'
import { convertLegacyTriggerToStoryboard, LEGACY_TRIGGER_TYPES } from '@shared/game/legacyTriggerConverter'
import type { ConditionDef } from '@shared/game/core'
import type { TriggerTarget } from '@shared/game/triggers'
import { ALL_SIGNALS } from '@shared/game/wireActs'
import { mapThingKey, mapThingOf, PROP_THING, TRIGGER_THING } from '@shared/maps'
import type { ArchiveFileInput } from '../../portability/archive'
import { readBytes, readJson, writeJson } from '../../util/fs'
import { worlds } from '../../worlds/store'
import { storyboards } from '../../worlds/storyboards'
import { registerConversion } from '../registry'

type Row = Record<string, unknown>
const rows = (v: unknown): Row[] =>
  Array.isArray(v) ? v.filter((x): x is Row => Boolean(x && typeof x === 'object' && !Array.isArray(x))) : []
const incomplete = (link: Row) => !link.signal || !link.act
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

function hasLegacyTriggerFields(raw: unknown): raw is Row {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false
  const t = raw as Row
  const type = str(t.type)
  if (type && LEGACY_TRIGGER_TYPES.has(type)) return true
  if (t.values && typeof t.values === 'object' && !Array.isArray(t.values) && Object.keys(t.values).length > 0) return true
  if ('needsItem' in t || 'needsFlag' in t || 'hiddenIfFlag' in t || 'setsFlag' in t) return true
  if ('storyboardId' in t || 'graph' in t || 'subInputs' in t || 'comps' in t) return true
  if (!Array.isArray(t.conditions) || !Array.isArray(t.targets)) return true
  return false
}

export type SaveExtractedBoard = (worldId: string, board: Row) => { id: string }

/**
 * Pure direct-to-current upgrader for a single map-use record:
 * converts v1 legacy trigger types, v2 flat flag/item/storyboard fields, inline graphs,
 * and bare map links into v3 spatial-glue TriggerDefs (`conditions` + `targets`).
 */
export function upgradeMapWires(
  use: Row,
  worldId: string,
  saveBoard: SaveExtractedBoard = (w, b) => storyboards.save(w, b)
): Row {
  const links = rows(use.links)
  const bareLinks = links.filter(incomplete)
  const triggers = rows(use.triggers).map((raw) => {
    const id = str(raw.id) || crypto.randomUUID()
    const name = str(raw.name) || 'Trigger'
    const fires = raw.fires === 'enter' || raw.fires === 'exit' || raw.fires === 'interact' ? raw.fires : 'interact'
    const once = raw.once === true

    // Existing v3 conditions + targets (if partially present)
    const conditions: ConditionDef[] = Array.isArray(raw.conditions)
      ? (raw.conditions as ConditionDef[]).filter((c) => Boolean(c && typeof c === 'object' && typeof c.type === 'string'))
      : []
    const targets: TriggerTarget[] = Array.isArray(raw.targets)
      ? (raw.targets as TriggerTarget[]).filter((t) => Boolean(t && typeof t === 'object' && typeof t.kind === 'string'))
      : []

    // Legacy v2 flat condition fields → composable ConditionDef[]
    const needsItem = str(raw.needsItem)
    const needsFlag = str(raw.needsFlag)
    const hiddenIfFlag = str(raw.hiddenIfFlag)
    if (needsItem && !conditions.some((c) => c.type === 'hasItem' && c.id === needsItem)) {
      conditions.push({ type: 'hasItem', id: needsItem })
    }
    if (needsFlag && !conditions.some((c) => c.type === 'storyFlag' && c.key === needsFlag)) {
      conditions.push({ type: 'storyFlag', key: needsFlag })
    }
    if (hiddenIfFlag && !conditions.some((c) => c.type === 'not' && (c.condition as ConditionDef | undefined)?.key === hiddenIfFlag)) {
      conditions.push({ type: 'not', condition: { type: 'storyFlag', key: hiddenIfFlag } })
    }

    // Legacy v1 `type` + `values` → extract to a real World board
    const legacyType = str(raw.type)
    const legacyValues =
      raw.values && typeof raw.values === 'object' && !Array.isArray(raw.values)
        ? (raw.values as Record<string, unknown>)
        : {}
    let extractedGraph: Row | null =
      raw.graph && typeof raw.graph === 'object' && !Array.isArray(raw.graph) ? (raw.graph as Row) : null
    let casterKey: string | null = null

    if (legacyType && LEGACY_TRIGGER_TYPES.has(legacyType)) {
      extractedGraph = convertLegacyTriggerToStoryboard({ id, name, type: legacyType, values: legacyValues }, worldId) as unknown as Row
      if (legacyType === 'effects' && typeof legacyValues.caster === 'string' && legacyValues.caster.trim()) {
        casterKey = mapThingKey(PROP_THING, legacyValues.caster.trim())
      }
    }

    // Check bare link to a map prop (if present) → explicit object target
    const from = mapThingKey(TRIGGER_THING, id)
    const linkedProp =
      casterKey ??
      bareLinks
        .flatMap((link) => {
          if (link.from === from) return [link.to]
          if (link.to === from) return [link.from]
          return []
        })
        .find((key): key is string => typeof key === 'string' && mapThingOf(key).type === PROP_THING) ??
      null

    if (linkedProp && !targets.some((t) => t.kind === 'object' && t.targetKey === linkedProp)) {
      targets.push({ id: crypto.randomUUID(), kind: 'object', targetKey: linkedProp })
    }

    // Legacy `storyboardId` or extracted inline `graph` → explicit board target
    const existingBoardId = str(raw.storyboardId)
    const subInputs =
      raw.subInputs && typeof raw.subInputs === 'object' && !Array.isArray(raw.subInputs) && Object.keys(raw.subInputs).length > 0
        ? Object.fromEntries(
            Object.entries(raw.subInputs as Record<string, unknown>).map(([k, v]) => [k, String(v ?? '')])
          )
        : undefined

    if (existingBoardId) {
      if (!targets.some((t) => t.kind === 'board' && t.boardId === existingBoardId)) {
        targets.push({
          id: crypto.randomUUID(),
          kind: 'board',
          boardId: existingBoardId,
          boardKind: 'storyboard',
          ...(subInputs ? { subInputs } : {})
        })
      }
    } else if (extractedGraph) {
      const boardId = str(extractedGraph.id) || `trig_${id}`
      const saved = saveBoard(worldId, {
        ...extractedGraph,
        id: boardId,
        worldId,
        title: str(extractedGraph.title) || name
      })
      if (!targets.some((t) => t.kind === 'board' && t.boardId === saved.id)) {
        targets.push({
          id: crypto.randomUUID(),
          kind: 'board',
          boardId: saved.id,
          boardKind: 'storyboard',
          ...(subInputs ? { subInputs } : {})
        })
      }
    }

    // Legacy `setsFlag` → companion flag-setting board so no existing world flag side-effect is lost
    const setsFlag = str(raw.setsFlag)
    if (setsFlag) {
      const flagBoardId = `trig_flag_${id}`
      const saved = saveBoard(worldId, {
        id: flagBoardId,
        worldId,
        title: `${name} — Set Flag`,
        description: `Sets story flag "${setsFlag}" when "${name}" fires.`,
        presentation: 'inline',
        trigger: { on: 'manual', once: false },
        entryNodeId: 'mut_1',
        nodes: [
          {
            id: 'mut_1',
            kind: 'world_mutation',
            title: `Set ${setsFlag}`,
            x: 120,
            y: 120,
            data: { setFlags: { [setsFlag]: true } }
          }
        ],
        edges: [],
        updatedAt: Date.now()
      })
      if (!targets.some((t) => t.kind === 'board' && t.boardId === saved.id)) {
        targets.push({ id: crypto.randomUUID(), kind: 'board', boardId: saved.id, boardKind: 'logic' })
      }
    }

    return {
      id,
      name,
      shape: raw.shape,
      fires,
      once,
      conditions,
      targets,
      ...(Array.isArray(raw.interactionPoints) && raw.interactionPoints.length > 0
        ? { interactionPoints: raw.interactionPoints }
        : {})
    }
  })

  const wires = links.map((l) => ({
    ...l,
    signal: l.signal || ALL_SIGNALS,
    act: l.act ?? { type: 'signal', signal: l.signal || '' }
  }))

  return { ...use, triggers, links: wires }
}

interface LegacyMapUseFile {
  worldId: string
  filePath: string
  rawDoc: Record<string, unknown>
  legacyCount: number
}

function scanLegacyMapTriggerFiles(): LegacyMapUseFile[] {
  const out: LegacyMapUseFile[] = []
  for (const w of worlds.list()) {
    const filePath = path.join(worlds.folder(w.id), 'maps.json')
    if (!fs.existsSync(filePath)) continue
    const rawDoc = readJson<unknown>(filePath, null)
    if (!rawDoc || typeof rawDoc !== 'object' || Array.isArray(rawDoc)) continue
    const doc = rawDoc as Record<string, unknown>
    const rawMaps = Array.isArray(doc.maps) ? doc.maps : []
    let legacyCount = 0
    for (const u of rawMaps) {
      if (!u || typeof u !== 'object' || Array.isArray(u)) continue
      legacyCount += rows((u as Row).links).filter(incomplete).length
      const trigs = Array.isArray((u as Row).triggers) ? ((u as Row).triggers as unknown[]) : []
      for (const trig of trigs) {
        if (hasLegacyTriggerFields(trig)) legacyCount++
      }
    }
    if (legacyCount > 0) {
      out.push({ worldId: w.id, filePath, rawDoc: doc, legacyCount })
    }
  }
  return out
}

registerConversion({
  id: 'trigger-zones-spatial-glue-v3',
  domain: 'map-triggers-storyboards',
  title: 'Upgrade TriggerZones to Spatial Glue',
  description:
    'Convert legacy map triggers into clean spatial TriggerZones with composable Pieces conditions and multi-target object/board links.',
  inspect() {
    const files = scanLegacyMapTriggerFiles()
    if (files.length === 0) return null
    return {
      affects: files.map(
        (f) => `worlds/${f.worldId}/maps.json (${f.legacyCount} trigger${f.legacyCount === 1 ? '' : 's'} or links)`
      )
    }
  },
  collectBackup() {
    const files = scanLegacyMapTriggerFiles()
    const out: ArchiveFileInput[] = []
    for (const f of files) {
      if (fs.existsSync(f.filePath)) {
        out.push({ name: `worlds/${f.worldId}/maps.json`, data: readBytes(f.filePath) })
      }
    }
    return out
  },
  apply() {
    const files = scanLegacyMapTriggerFiles()
    if (files.length === 0) return { summary: 'No legacy TriggerZones found.' }

    let totalUpgraded = 0
    for (const file of files) {
      const rawMaps = Array.isArray(file.rawDoc.maps) ? file.rawDoc.maps : []
      const nextMaps = rawMaps.map((entry) => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry
        const use = entry as Row
        if (!rows(use.links).some(incomplete) && !rows(use.triggers).some(hasLegacyTriggerFields)) return use
        totalUpgraded += rows(use.triggers).filter(hasLegacyTriggerFields).length
        return upgradeMapWires(use, file.worldId)
      })

      const maps = JSON.parse(JSON.stringify(nextMaps)) as unknown[]
      writeJson(file.filePath, { ...file.rawDoc, maps })

      // Verify written maps.json is readable before finishing
      const verified = readJson<unknown>(file.filePath, null)
      if (!verified || typeof verified !== 'object') {
        throw new Error(`Verification failed after upgrading ${file.filePath}`)
      }
      worlds.emit('changed', file.worldId)
    }

    return { summary: `Upgraded ${totalUpgraded} TriggerZone${totalUpgraded === 1 ? '' : 's'} across ${files.length} world${files.length === 1 ? '' : 's'}.` }
  }
})
