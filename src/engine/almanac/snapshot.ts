import type {
  Almanac,
  AlmanacSnapshotCast,
  AlmanacSnapshotEvent,
  AlmanacSnapshotFaction,
  AlmanacSnapshotLore,
  AlmanacSnapshotParty,
  AlmanacSnapshotPlace,
  AlmanacWorldSnapshot
} from '@shared/almanac'
import { eventPlace } from '@shared/game/worldEvents'
import { PLACE_TYPE_KEY } from '@shared/world'
import { factions } from '../factions/store'
import { findSheet, getSheet } from '../library/sheets'
import { noteFailure } from '../util/report'
import { worldEvents } from '../worlds/events'
import { knowledge } from '../worlds/knowledge'
import { npcs } from '../worlds/npcs'
import { saves } from '../worlds/saves'
import { worlds } from '../worlds/store'
import { almanacs } from './store'

function textOf(val: unknown): string {
  if (typeof val === 'string') return val.trim()
  if (Array.isArray(val)) return val.map((v) => (typeof v === 'string' ? v.trim() : '')).filter(Boolean).join(', ')
  return ''
}

function summarize(text: string, max = 240): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean
}

/**
 * Builds a lightweight, self-contained metadata snapshot of a World (and optional Save)
 * so an Almanac remains 100% readable even if the World or Save is later deleted.
 */
export function buildAlmanacWorldSnapshot(worldId: string, saveId?: string | null): AlmanacWorldSnapshot | null {
  if (!worldId || !worlds.exists(worldId)) return null
  const meta = worlds.meta(worldId)
  const save = saveId ? saves.read(saveId) : saves.current(worldId)

  const rawPlaces = worlds.entities(worldId, PLACE_TYPE_KEY, true, 'play')
  const places: AlmanacSnapshotPlace[] = Object.entries(rawPlaces).map(([key, row]) => {
    const name = textOf(row.name) || textOf(row.title) || key
    const region = textOf(row.region) || textOf(row.parent) || undefined
    const summary = summarize(textOf(row.description) || textOf(row.summary) || textOf(row.notes))
    return {
      key,
      name,
      ...(region ? { region } : {}),
      ...(summary ? { summary } : {})
    }
  })

  const standByActor = new Map<string, string>()
  for (const use of worlds.outlineUses(worldId)) {
    for (const actorId of Object.keys(use.stand ?? {})) {
      standByActor.set(actorId, use.map)
    }
  }
  if (save?.stand) {
    for (const [mapId, stand] of Object.entries(save.stand)) {
      for (const actorId of Object.keys(stand ?? {})) {
        standByActor.set(actorId, mapId)
      }
    }
  }

  const cast: AlmanacSnapshotCast[] = npcs.list(worldId, 'play').map((npc) => {
    const enabledRoles = npc.roles
      ? Object.entries(npc.roles)
          .filter(([, v]) => Boolean(v))
          .map(([k]) => k)
      : []
    const role = enabledRoles.length ? enabledRoles.join(', ') : npc.values?.Identity || undefined
    const lastWhere =
      standByActor.get(`${worldId}/npc/${npc.id}`) ||
      standByActor.get(npc.id) ||
      undefined
    const portrait = npc.image || undefined
    const summary = summarize(npc.values?.Identity || npc.values?.Appearance || '')
    return {
      id: npc.id,
      name: npc.title || npc.id,
      ...(role ? { role: summarize(role, 80) } : {}),
      ...(lastWhere ? { lastWhere } : {}),
      ...(portrait ? { portrait } : {}),
      ...(summary ? { summary } : {})
    }
  })

  const factionList: AlmanacSnapshotFaction[] = factions.list(worldId, 'play').map((f) => ({
    id: f.id,
    name: f.name,
    ...(f.defaultStance ? { stance: f.defaultStance } : {}),
    ...(typeof f.power === 'number' ? { power: f.power } : {}),
    ...(f.description ? { summary: summarize(f.description) } : {})
  }))

  const lore: AlmanacSnapshotLore[] = knowledge.list(worldId).map((k) => ({
    id: k.id,
    title: k.name,
    summary: summarize(k.text, 360),
    ...(k.tags.length ? { tags: k.tags } : {})
  }))

  const events: AlmanacSnapshotEvent[] = worldEvents.list(worldId).map((ev) => {
    const where = eventPlace(ev) || (ev.scope?.refId ? ev.scope.refId : undefined)
    return {
      id: ev.id,
      title: ev.title,
      status: ev.status,
      ...(where ? { where } : {}),
      ...(ev.premise ? { summary: summarize(ev.premise) } : {})
    }
  })

  const party: AlmanacSnapshotParty[] = []
  const partyIds = new Set<string>()
  if (save) {
    for (const sheetId of Object.keys(save.characters)) partyIds.add(sheetId)
  }
  if (meta.player) partyIds.add(meta.player)
  for (const sheetId of partyIds) {
    const found = findSheet(sheetId, worldId)
    if (!found) {
      party.push({ id: sheetId, name: sheetId })
      continue
    }
    try {
      const sheet = getSheet(found)
      const role = sheet.values?.Identity ? summarize(sheet.values.Identity, 80) : undefined
      party.push({
        id: sheet.id,
        name: sheet.title || sheet.id,
        ...(role ? { role } : {}),
        ...(sheet.image ? { portrait: sheet.image } : {})
      })
    } catch (err) {
      noteFailure(err, 'almanac', `Could not read party sheet "${sheetId}" for Almanac snapshot`)
      party.push({ id: sheetId, name: sheetId })
    }
  }

  return {
    worldName: meta.name,
    ...(meta.tags?.length ? { worldTags: meta.tags } : {}),
    ...(meta.launch?.premise ? { premise: summarize(meta.launch.premise, 400) } : {}),
    ...(meta.launch?.coverImage ? { coverImage: meta.launch.coverImage } : {}),
    capturedAt: Date.now(),
    cast,
    places,
    factions: factionList,
    lore,
    events,
    party
  }
}

/** Captures and persists a fresh World Snapshot onto a single Almanac. */
export function snapshotAlmanac(almanacId: string): Almanac | null {
  const alm = almanacs.find(almanacId)
  if (!alm || !alm.worldId) return alm ?? null
  const snap = buildAlmanacWorldSnapshot(alm.worldId, alm.saveId)
  if (!snap) return alm
  return almanacs.save({ ...alm, snapshot: snap }, alm.id)
}

/** Freezes World Snapshots for every Almanac linked to a Save right before the Save is removed. */
export function snapshotAlmanacsForSave(saveId: string): void {
  const save = saves.read(saveId)
  for (const alm of almanacs.list()) {
    if (alm.saveId !== saveId && alm.id !== save?.almanacId) continue
    const worldId = alm.worldId ?? save?.world ?? null
    if (!worldId) continue
    try {
      const snap = buildAlmanacWorldSnapshot(worldId, saveId)
      if (snap) almanacs.save({ ...alm, snapshot: snap }, alm.id)
    } catch (err) {
      noteFailure(err, 'almanac', `Could not snapshot Almanac "${alm.title}" before save removal`)
    }
  }
}

/** Freezes World Snapshots for every Almanac linked to a World right before the World is deleted. */
export function snapshotAlmanacsForWorld(worldId: string): void {
  for (const alm of almanacs.list()) {
    if (alm.worldId !== worldId) continue
    try {
      const snap = buildAlmanacWorldSnapshot(worldId, alm.saveId)
      if (snap) almanacs.save({ ...alm, snapshot: snap }, alm.id)
    } catch (err) {
      noteFailure(err, 'almanac', `Could not snapshot Almanac "${alm.title}" before world deletion`)
    }
  }
}
