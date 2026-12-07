import fs from 'node:fs'
import path from 'node:path'
import { convertLegacyTriggerToStoryboard, LEGACY_TRIGGER_TYPES } from '@shared/game/legacyTriggerConverter'
import { mapThingKey, PROP_THING, TRIGGER_THING } from '@shared/maps'
import type { ArchiveFileInput } from '../../portability/archive'
import { readBytes, readJson, writeJson } from '../../util/fs'
import { worlds } from '../../worlds/store'
import { registerConversion } from '../registry'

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
): { trigger: Record<string, unknown>; casterLink: { id: string; from: string; to: string } | null } {
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : crypto.randomUUID()
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Trigger'
  const type = typeof raw.type === 'string' ? raw.type.trim() : 'note'
  const values =
    raw.values && typeof raw.values === 'object' && !Array.isArray(raw.values)
      ? (raw.values as Record<string, unknown>)
      : {}
  const graph = convertLegacyTriggerToStoryboard({ id, name, type, values }, worldId)
  const casterObjectId = type === 'effects' && typeof values.caster === 'string' ? values.caster.trim() : ''
  const casterLink = casterObjectId
    ? {
        id: crypto.randomUUID(),
        from: mapThingKey(PROP_THING, casterObjectId),
        to: mapThingKey(TRIGGER_THING, id)
      }
    : null

  const { type: _oldType, values: _oldValues, ...rest } = raw
  return {
    trigger: {
      ...rest,
      id,
      name,
      graph
    },
    casterLink
  }
}

registerConversion({
  id: 'map-triggers-to-storyboards-v1',
  domain: 'map-triggers-storyboards',
  title: 'Upgrade Map Triggers to Storyboards',
  description:
    'Map triggers (Notes, Portals, Checks, Shops, Effects, etc.) now run unified Storyboards directly. This one-time upgrade converts your existing map triggers into inline Storyboards while keeping their zones, flags, and item gates intact.',
  inspect() {
    const files = scanLegacyMapTriggerFiles()
    if (files.length === 0) return null
    return {
      affects: files.map(
        (f) =>
          `worlds/${f.worldId}/maps.json (${f.legacyTriggerCount} legacy map ${f.legacyTriggerCount === 1 ? 'trigger' : 'triggers'} → inline Storyboards)`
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
        const u = entry as Record<string, unknown>
        if (!Array.isArray(u.triggers)) return u
        const addedLinks: { id: string; from: string; to: string }[] = []
        const nextTriggers = u.triggers.map((trig) => {
          if (!isLegacyTrigger(trig)) return trig
          const { trigger, casterLink } = convertTriggerRecord(trig, file.worldId)
          if (casterLink) addedLinks.push(casterLink)
          return trigger
        })
        const existingLinks = Array.isArray(u.links) ? u.links : []
        return {
          ...u,
          triggers: nextTriggers,
          ...(addedLinks.length ? { links: [...existingLinks, ...addedLinks] } : {})
        }
      })

      writeJson(file.filePath, { ...file.rawDoc, maps: nextMaps })

      const verified = readJson<Record<string, unknown> | null>(file.filePath, null)
      const verifiedMaps = verified && Array.isArray(verified.maps) ? verified.maps : []
      for (const entry of verifiedMaps) {
        if (!entry || typeof entry !== 'object') continue
        const trigs = Array.isArray((entry as Record<string, unknown>).triggers)
          ? ((entry as Record<string, unknown>).triggers as unknown[])
          : []
        if (trigs.some(isLegacyTrigger)) {
          throw new Error(`Verification failed: legacy map triggers still present in ${file.filePath}`)
        }
      }
    }

    worlds.emit('changed')
  }
})
