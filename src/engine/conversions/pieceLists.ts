import fs from 'node:fs'
import path from 'node:path'
import type { EntityRecord } from '@shared/game/core'
import { defTypes, type DefType } from '@shared/game/defs'
import type { GameSave } from '@shared/game/save'
import type { MapData, WorldMapUse } from '@shared/maps'
import { data } from '../data/hub'
import { getSheet, setGame, sheetIds } from '../library/sheets'
import { maps } from '../maps/store'
import { outlineEdit } from '@shared/mapLayers'
import { gameDefs } from '../../modules/game/store'
import { mapObjectsStore } from '../mapObjects/store'
import { readBytes, readJson, writeJson } from '../util/fs'
import { dataRoot } from '../util/paths'
import { npcs } from '../worlds/npcs'
import { saves } from '../worlds/saves'
import { storyboards } from '../worlds/storyboards'
import { worlds } from '../worlds/store'
import { registerConversion } from './registry'
import type { Converted } from './trees/pieceLists'

export interface StoredPlan {
  label: string
  file: string
  world: string | null
  count: number
  write: () => void
  verify: () => boolean
}

/** Extra save work beside the piece lists, given the converted save and the raw file. */
export interface SaveExtra {
  convert: (save: GameSave, raw: Record<string, unknown>, mapById: (id: string) => MapData | null) => { save: GameSave; count: number }
  /** True when the raw file on disk has nothing of the old shape left. */
  clean: (raw: Record<string, unknown>) => boolean
  /** Old fields of the file this is the last to read: they go once it has. */
  retires?: readonly string[]
}

/**
 * A converted save (`next`) with every field of its file (`raw`) that today's saves (`read`) don't have, except those
 * `retires`: another converter still has to move them, and writing only what was read would throw them away.
 */
export function withWaiting(next: GameSave, raw: Record<string, unknown>, read: GameSave, retires: readonly string[] = []): GameSave {
  return { ...Object.fromEntries(Object.entries(raw).filter(([key]) => !(key in read) && !retires.includes(key))), ...next }
}

/** Extra work beside the piece lists: on a definition file (by def type) and on each save. */
export interface PlanExtras {
  /** Runs on the definition file of this one def type. */
  defs?: { type: string; convert: (defs: Record<string, unknown>[]) => Converted }
  save?: SaveExtra
}

/** Every stored place that holds piece lists, with what converting it would change. */
/** `convert` is given the def type when it runs on a definition file, so it knows what holds each definition's pieces. */
export function storedPiecePlans(convert: (value: unknown, defType?: DefType) => Converted, extras: PlanExtras = {}): StoredPlan[] {
  const saveExtra = extras.save
  const has = (v: unknown): boolean => convert(v).count > 0
  const out: StoredPlan[] = []

  for (const t of defTypes()) {
    const file = path.join(dataRoot, 'moduledata', 'game', `${t.type}.json`)
    if (!fs.existsSync(file)) continue
    const convertDefs = (defs: unknown[]): Converted => {
      const r = convert(defs, t)
      const more = extras.defs?.type === t.type ? extras.defs.convert(r.value as Record<string, unknown>[]) : { value: r.value, count: 0 }
      return { value: more.value, count: r.count + more.count }
    }
    const r = convertDefs(readJson<unknown[]>(file, []))
    if (!r.count) continue
    const next = r.value as Record<string, unknown>[]
    out.push({
      label: `game/${t.type}.json`,
      file,
      world: null,
      count: r.count,
      write: () => {
        for (const def of next) gameDefs.save(t.type, def, String(def.id))
      },
      verify: () => convertDefs(readJson<unknown[]>(file, [])).count === 0
    })
  }

  out.push(...objectLibraryPlans(convert))

  // Pieces are in a map's outline (its objects, spawners and triggers), never in its chunks: no chunk is read or written.
  const convertedMaps = new Map<string, MapData>()
  for (const meta of maps.list()) {
    const outline = maps.outline(meta.id)
    if (!outline) continue
    const r = convert(outline.map)
    if (!r.count) continue
    const next = r.value as MapData
    convertedMaps.set(meta.id, next)
    out.push({
      label: `maps/${meta.id}.json`,
      file: maps.file(meta.id),
      world: null,
      count: r.count,
      write: () => void maps.saveParts(outlineEdit(outline, next)),
      verify: () => !has(maps.outline(meta.id)?.map)
    })
  }
  const mapById = (id: string): MapData | null => convertedMaps.get(id) ?? maps.outline(id)?.map ?? null

  for (const w of worlds.list()) {
    for (const { use, ...outline } of worlds.mapOutlineList(w.id)) {
      const r = convert(use)
      if (!r.count) continue
      const next = r.value as WorldMapUse
      out.push({
        label: `worlds/${w.id}/maps/${use.map}.json`,
        file: worlds.mapFile(w.id, use.map),
        world: w.id,
        count: r.count,
        write: () => void worlds.saveMapParts(w.id, next, outlineEdit({ ...outline, map: use.instance }, next.instance)),
        verify: () => !has(worlds.outlineUse(w.id, use.map))
      })
    }
    for (const npc of npcs.list(w.id, 'template')) {
      const n = convert(npc)
      if (!n.count) continue
      out.push({
        label: `worlds/${w.id}/npcs.json (${npc.title})`,
        file: path.join(dataRoot, 'worlds', w.id, 'npcs.json'),
        world: w.id,
        count: n.count,
        write: () => void npcs.saveTemplate(w.id, n.value, npc.id),
        verify: () => !has(npcs.find(npc.id, w.id, 'template'))
      })
    }
  }

  for (const meta of sheetIds()) {
    const sheet = getSheet(meta.id)
    if (!sheet.game) continue
    const r = convert(sheet.game)
    if (!r.count) continue
    out.push({ label: `pages (${sheet.title})`, file: data.pages.fileFor(sheet.id), world: null, count: r.count, write: () => void setGame(sheet.id, r.value as EntityRecord), verify: () => !has(getSheet(sheet.id).game) })
  }

  for (const save of saves.all()) {
    const file = path.join(dataRoot, 'saves', `${save.id}.json`)
    const r = convert(save)
    const raw = readJson<Record<string, unknown>>(file, {})
    const extra = saveExtra ? saveExtra.convert(r.value as GameSave, raw, mapById) : { save: r.value as GameSave, count: 0 }
    if (!r.count && !extra.count) continue
    const next = withWaiting(extra.save, convert(raw).value as Record<string, unknown>, save, saveExtra?.retires)
    out.push({
      label: `saves/${save.id}.json`,
      file,
      world: save.world,
      count: r.count + extra.count,
      write: () => void saves.write(next),
      verify: () => {
        const disk = readJson<Record<string, unknown>>(file, {})
        return !has(disk) && (!saveExtra || saveExtra.clean(disk))
      }
    })
  }
  return out
}

/** The library of saved map objects. */
function objectLibraryPlans(convert: (value: unknown) => Converted): StoredPlan[] {
  const name = 'mapObjects.json'
  const file = path.join(dataRoot, name)
  if (!fs.existsSync(file)) return []
  const r = convert(readJson<unknown>(file, []))
  if (!r.count) return []
  const write = () => {
    writeJson(file, r.value)
    mapObjectsStore.emit('changed')
  }
  return [{ label: name, file, world: null, count: r.count, write, verify: () => convert(readJson<unknown>(file, [])).count === 0 }]
}

/** Every stored Storyboard file (global and each world's), read raw so nothing the current cleaning would drop is lost before converting. */
export function storyboardPlans(convert: (value: unknown) => Converted): StoredPlan[] {
  const out: StoredPlan[] = []
  for (const world of ['', ...worlds.list().map((w) => w.id)]) {
    const dir = path.dirname(storyboards.fileFor(world, 'board'))
    if (!fs.existsSync(dir)) continue
    for (const name of fs.readdirSync(dir).filter((n) => n.endsWith('.json'))) {
      const file = path.join(dir, name)
      const id = path.basename(name, '.json')
      const r = convert(readJson<unknown>(file, null))
      if (!r.count) continue
      out.push({
        label: `storyboards/${world || 'global'}/${name}`,
        file,
        world: world || null,
        count: r.count,
        write: () => void storyboards.save(world, r.value, id),
        verify: () => convert(readJson<unknown>(file, null)).count === 0
      })
    }
  }
  return out
}

/** Registers a one-time conversion that rewrites stored piece lists everywhere they live. */
export function registerPieceListConversion(spec: { id: string; domain: string; title: string; description: string; done: string; plans: () => StoredPlan[] }): void {
  registerConversion({
    id: spec.id,
    domain: spec.domain,
    title: spec.title,
    description: spec.description,
    blocking: true,
    inspect() {
      const found = spec.plans()
      return found.length ? { affects: found.map((p) => `${p.label} (${p.count})`) } : null
    },
    collectBackup() {
      return [...new Set(spec.plans().map((p) => p.file))]
        .filter((f) => fs.existsSync(f))
        .map((f) => ({ name: path.relative(dataRoot, f).replace(/\\/g, '/'), data: readBytes(f) }))
    },
    apply() {
      const found = spec.plans()
      for (const p of found) {
        p.write()
        if (!p.verify()) throw new Error('Could not verify ' + p.label)
      }
      for (const world of new Set(found.flatMap((p) => (p.world ? [p.world] : [])))) npcs.emit('changed', world)
      return { summary: `Converted ${found.length} file${found.length === 1 ? '' : 's'} to ${spec.done}.` }
    }
  })
}
