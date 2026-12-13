import fs from 'node:fs'
import path from 'node:path'
import { convertLegacyTriggerToStoryboard, LEGACY_TRIGGER_TYPES } from '@shared/game/legacyTriggerConverter'
import { isDeepStrictEqual } from 'node:util'
import { ALL_SIGNALS } from '@shared/game/wireActs'
import { mapThingOf, mapThingKey, PROP_THING, TRIGGER_THING } from '@shared/maps'
import type { ArchiveFileInput } from '../../portability/archive'
import { readBytes, readJson, writeJson } from '../../util/fs'
import { worlds } from '../../worlds/store'
import { registerConversion } from '../registry'

type Row = Record<string, unknown>
const rows = (v: unknown): Row[] => Array.isArray(v) ? v.filter(x => x && typeof x === 'object' && !Array.isArray(x)) : []
const incomplete = (link: Row) => !link.signal || !link.act

export function upgradeMapWires(use: Row, worldId: string): Row {
  const links = rows(use.links)
  const bareLinks = links.filter(incomplete)
  const bodies: Row[] = []
  const triggers = rows(use.triggers).map(raw => {
    const { trigger, caster } = isLegacyTrigger(raw) ? convertTriggerRecord(raw, worldId) : { trigger: raw, caster: null }
    const from = mapThingKey(TRIGGER_THING, String(trigger.id))
    const to = caster ?? bareLinks.flatMap(link => {
      if (link.from === from) return [link.to]
      if (link.to === from) return [link.from]
      return []
    }).find(key => typeof key === 'string' && mapThingOf(key).type === PROP_THING)
    if (!to || (!trigger.graph && !trigger.storyboardId)) return trigger
    const { graph, storyboardId, subInputs, ...rest } = trigger
    const body = { ...(graph ? { graph } : {}), ...(storyboardId ? { storyboardId } : {}), ...(subInputs ? { subInputs } : {}) }
    bodies.push({ id: crypto.randomUUID(), from, to, signal: trigger.fires === 'enter' ? 'OnEnter' : 'OnInteract', act: { type: 'body', body } })
    return rest
  })
  const wires = links.map(l => ({
    ...l, signal: l.signal || ALL_SIGNALS, act: l.act ?? { type: 'signal', signal: l.signal || '' }
  }))
  return { ...use, triggers, links: [...wires, ...bodies] }
}

interface LegacyMapUseFile {
  worldId: string
  filePath: string
  rawDoc: Record<string, unknown>
  legacyTriggerCount: number
}

function isLegacyTrigger(raw: unknown): raw is Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false
  const t = raw as Record<string, unknown>
  const type = typeof t.type === 'string' ? t.type.trim() : ''
  if (type && LEGACY_TRIGGER_TYPES.has(type)) return true
  if (
    t.values &&
    typeof t.values === 'object' &&
    !Array.isArray(t.values) &&
    Object.keys(t.values).length > 0 &&
    !t.graph &&
    !t.storyboardId
  ) {
    return true
  }
  return false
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
    let legacyTriggerCount = 0
    for (const u of rawMaps) {
      if (!u || typeof u !== 'object' || Array.isArray(u)) continue
      legacyTriggerCount += rows((u as Row).links).filter(incomplete).length
      const trigs = Array.isArray((u as Record<string, unknown>).triggers)
        ? ((u as Record<string, unknown>).triggers as unknown[])
        : []
      for (const trig of trigs) {
        if (isLegacyTrigger(trig)) legacyTriggerCount++
      }
    }
    if (legacyTriggerCount > 0) {
      out.push({ worldId: w.id, filePath, rawDoc: doc, legacyTriggerCount })
    }
  }
  return out
}

function convertTriggerRecord(
  raw: Record<string, unknown>,
  worldId: string
): { trigger: Record<string, unknown>; caster: string | null } {
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : crypto.randomUUID()
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Trigger'
  const type = typeof raw.type === 'string' ? raw.type.trim() : 'note'
  const values =
    raw.values && typeof raw.values === 'object' && !Array.isArray(raw.values)
      ? (raw.values as Record<string, unknown>)
      : {}
  const graph = convertLegacyTriggerToStoryboard({ id, name, type, values }, worldId)
  const casterObjectId = type === 'effects' && typeof values.caster === 'string' ? values.caster.trim() : ''
  const caster = casterObjectId ? mapThingKey(PROP_THING, casterObjectId) : null

  const { type: _oldType, values: _oldValues, ...rest } = raw
  return {
    trigger: {
      ...rest,
      id,
      name,
      graph
    },
    caster
  }
}

registerConversion({
  id: 'map-triggers-and-wires-v2',
  domain: 'map-triggers-storyboards',
  title: 'Upgrade Map Triggers and Wires',
  description:
    'Convert map links to wires and bind trigger storyboards to explicit targets.',
  inspect() {
    const files = scanLegacyMapTriggerFiles()
    if (files.length === 0) return null
    return {
      affects: files.map(
        (f) =>
          `worlds/${f.worldId}/maps.json (${f.legacyTriggerCount} map triggers or links)`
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
    if (files.length === 0) return

    for (const file of files) {
      const rawMaps = Array.isArray(file.rawDoc.maps) ? file.rawDoc.maps : []
      const nextMaps = rawMaps.map((entry) => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry
        const use = entry as Row
        if (!rows(use.links).some(incomplete) && !rows(use.triggers).some(isLegacyTrigger)) return use
        return upgradeMapWires(use, file.worldId)
      })

      const maps = JSON.parse(JSON.stringify(nextMaps)) as unknown[]
      writeJson(file.filePath, { ...file.rawDoc, maps })

      const verified = readJson<Record<string, unknown> | null>(file.filePath, null)
      if (!isDeepStrictEqual(verified?.maps, maps)) throw new Error('Map wire verification failed for ' + file.filePath)
    }

    worlds.emit('changed')
  }
})
