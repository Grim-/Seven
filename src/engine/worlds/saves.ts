import fs from 'node:fs'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import type { MapMark } from '@shared/mapLayers/trim'
import { cleanClockState, cleanSave, findRegion, isEarlierSave, partyMembers, saveMeta, type GameSave, type SaveMeta, type WorldSaves } from '@shared/game/save'
import type { ClockState } from '@shared/game/core/clock'
import { allBeings, BeingError, beingOf, moveBeing, putBeing, type BeingRecord, type PresenceRecord } from '@shared/game/beings'
import { cleanEntityRecord } from '@shared/worldNpcs'
import { dataRoot } from '../util/paths'
import { readJson, removePath, writeJson } from '../util/fs'
import { WorldError } from './store'
import { notFound } from '@shared/errors'

const ROOT = path.join(dataRoot, 'saves')
const POINTERS = path.join(ROOT, 'current.json')
const CHATS = path.join(ROOT, 'chats.json')

class SaveStore extends EventEmitter {
  private cache = new Map<string, GameSave>()
  /** Saves whose file an earlier Seven wrote: writing back what was read of them would lose where everyone stands. */
  private unconverted = new Set<string>()
  private shapers: ((save: GameSave) => GameSave)[] = []

  /** A rule every save is written through, such as spawning the placed things of a map that just entered play. */
  shapeWith(shape: (save: GameSave) => GameSave): void {
    this.shapers.push(shape)
  }

  /** Whether `id` can name a save file (it stays inside the saves folder and isn't one of its own files). */
  private isSaveId(id: string): boolean {
    return /^[a-z0-9_-]+$/.test(id) && id !== 'current' && id !== 'chats'
  }

  private file(id: string): string {
    if (!this.isSaveId(id)) throw new WorldError(`"${id}" is not a save id.`)
    return path.join(ROOT, `${id}.json`)
  }

  private ids(): string[] {
    if (!fs.existsSync(ROOT)) return []
    return fs
      .readdirSync(ROOT)
      .filter((f) => f.endsWith('.json') && f !== 'current.json' && f !== 'chats.json')
      .map((f) => f.slice(0, -5))
  }

  read(id: string): GameSave | null {
    const hit = this.cache.get(id)
    if (hit) return hit
    if (!this.isSaveId(id)) return null
    const file = this.file(id)
    if (!fs.existsSync(file)) return null
    const raw = readJson<Record<string, unknown>>(file, {})
    // An earlier Seven's save is only shown until it is converted: nothing writes over its file before then.
    if (isEarlierSave(raw)) this.unconverted.add(id)
    else this.unconverted.delete(id)
    const save = cleanSave(raw, id)
    this.cache.set(id, save)
    return save
  }

  /** Whether an earlier Seven wrote this save and it is not converted yet, so it can only be looked at. */
  isEarlier(id: string): boolean {
    return this.unconverted.has(id)
  }

  get(id: string): GameSave {
    const save = this.read(id)
    if (!save) throw notFound(new WorldError(`There is no save "${id}"`))
    return save
  }

  evict(id?: string): void {
    if (id) this.cache.delete(id)
    else this.cache.clear()
  }

  write(save: GameSave): GameSave {
    if (this.unconverted.has(save.id)) throw new WorldError(`"${save.name}" was saved in an earlier Seven. Say yes to the data conversion Seven offers when it opens, then play it.`)
    const next = { ...this.shapers.reduce((s, shape) => shape(s), save), updatedAt: Date.now() }
    fs.mkdirSync(ROOT, { recursive: true })
    writeJson(this.file(save.id), next)
    this.cache.set(save.id, next)
    this.emit('changed', next.world)
    return next
  }

  change(id: string, fn: (save: GameSave) => GameSave): GameSave {
    return this.write(fn(this.get(id)))
  }

  all(): GameSave[] {
    return this.ids()
      .map((id) => this.read(id))
      .filter((s): s is GameSave => s !== null)
      .sort((a, b) => b.updatedAt - a.updatedAt)
  }

  list(world?: string): SaveMeta[] {
    return this.all()
      .filter((s) => world === undefined || s.world === world)
      .map(saveMeta)
  }

  /** Where the party of each of a world's saves stands on one map layer, each spot named after its save. */
  partyMarks(world: string, map: string, layer: string): MapMark[] {
    return this.all()
      .filter((s) => s.world === world)
      .flatMap((save) =>
        partyMembers(save).flatMap((actor) => {
          const here = save.stand[map]?.[actor]
          return here?.layer === layer ? [{ name: `The party of ${save.name}`, at: here.at }] : []
        })
      )
  }

  private pointers(): Record<string, string> {
    const raw = readJson<Record<string, unknown>>(POINTERS, {})
    return Object.fromEntries(Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === 'string'))
  }

  private point(world: string, id: string): void {
    fs.mkdirSync(ROOT, { recursive: true })
    writeJson(POINTERS, { ...this.pointers(), [world]: id })
    this.emit('changed', world)
  }

  currentId(world: string): string | null {
    const pointed = this.pointers()[world]
    if (pointed && this.read(pointed)?.world === world) return pointed
    return this.all().find((s) => s.world === world)?.id ?? null
  }

  currentOrNull(world: string): GameSave | null {
    const id = this.currentId(world)
    return id ? this.read(id) : null
  }

  current(world: string): GameSave | null {
    return this.currentOrNull(world)
  }

  worldSaves(world: string): WorldSaves {
    return { current: this.currentId(world), saves: this.list(world) }
  }

  create(world: string, name: string, copy: boolean, initialize?: (blank: GameSave) => GameSave): GameSave {
    const from = copy ? this.currentOrNull(world) : null
    const taken = new Set(this.ids())
    let n = 1
    while (taken.has(`save_${n}`)) n++
    const id = `save_${n}`
    const now = Date.now()
    const base = cleanSave({ world }, id)
    const blank = initialize ? initialize(base) : base
    const save: GameSave = from ? { ...structuredClone(from), id, world, characters: {}, stand: {}, journeys: {}, cameFrom: undefined, createdAt: now } : { ...blank, createdAt: now }
    const made = this.write({ ...save, name: name.trim() || `Save ${n}` })
    this.point(world, id)
    return made
  }

  select(world: string, id: string): GameSave {
    const save = this.get(id)
    if (save.world !== world) throw new WorldError(`${save.name} is a save of another world.`)
    this.point(world, id)
    return save
  }

  rename(id: string, name: string): GameSave {
    return this.change(id, (s) => ({ ...s, name: name.trim() || s.name }))
  }

  remove(id: string): boolean {
    const save = this.read(id)
    if (!save) return false
    if (Object.keys(save.characters).length) throw new WorldError(`${save.name} still has characters in it. Take them out first.`)
    removePath(this.file(id))
    this.cache.delete(id)
    const pins = this.pins()
    for (const [chat, list] of Object.entries(pins)) for (const [world, pinned] of Object.entries(list)) if (pinned === id) delete pins[chat][world]
    writeJson(CHATS, pins)
    this.emit('changed', save.world)
    return true
  }

  markUsed(id: string, trigger: string, flag: string): GameSave {
    return this.change(id, (s) => ({ ...s, used: s.used.includes(trigger) ? s.used : [...s.used, trigger], flags: flag ? { ...s.flags, [flag]: true } : s.flags }))
  }

  findRegion(id: string, sheets: string[], region: string): GameSave {
    if (!Array.isArray(sheets) || !sheets.every((s) => typeof s === 'string')) throw new WorldError('Sheets must be a list of character ids.')
    if (typeof region !== 'string' || !region) throw new WorldError('A region key is needed.')
    const save = this.get(id)
    const next = findRegion(save, sheets, region)
    return next === save ? save : this.change(id, () => next)
  }

  setFlag(id: string, flag: string): GameSave {
    return this.change(id, (s) => ({ ...s, flags: { ...s.flags, [flag]: true } }))
  }

  writeClock(id: string, clockId: string, clock: ClockState): GameSave {
    return this.change(id, (s) => ({ ...s, clockId, clock: cleanClockState(clock) }))
  }

  beings(id: string): BeingRecord[] {
    return allBeings(this.get(id))
  }

  being(id: string, uid: string): BeingRecord | null {
    return beingOf(this.get(id), uid)
  }

  putBeing(id: string, being: BeingRecord): BeingRecord {
    const entity = cleanEntityRecord(being?.entity)
    if (!entity) throw new BeingError('A being needs a game entity with a uid, a template and components.')
    const saved = this.change(id, (s) => putBeing(s, { ...being, entity }))
    return beingOf(saved, entity.uid) ?? being
  }

  moveBeing(id: string, uid: string, presence: PresenceRecord): BeingRecord {
    const saved = this.change(id, (s) => moveBeing(s, uid, presence))
    const moved = beingOf(saved, uid)
    if (!moved) throw new BeingError(`There is no being "${uid}".`)
    return moved
  }

  private pins(): Record<string, Record<string, string>> {
    return readJson<Record<string, Record<string, string>>>(CHATS, {})
  }

  pinned(chat: string, world: string): string | null {
    return this.pins()[chat]?.[world] ?? null
  }

  pin(chat: string, world: string, id: string): void {
    const pins = this.pins()
    if (pins[chat]?.[world] === id) return
    fs.mkdirSync(ROOT, { recursive: true })
    writeJson(CHATS, { ...pins, [chat]: { ...(pins[chat] ?? {}), [world]: id } })
  }

  holding(sheet: string): GameSave | null {
    return this.all().find((s) => sheet in s.characters) ?? null
  }
}

export const saves = new SaveStore()
