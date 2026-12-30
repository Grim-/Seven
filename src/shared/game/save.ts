import { cleanInterior, type InteriorVisit } from './interior'
import { cleanCameFrom, type CameFrom } from './crossing/cameFrom'
import type { ClockState } from './core/clock'
import type { EntityRecord } from './core/GameEntity'
import type { Point } from '../shapes'
import { cleanStand, type JourneyEntry, type MapSpot, type Standing, type WorldMapUse, type WorldSpot } from '../maps'
import type { WorldPost } from '../world'
import { cleanEntityRecord, cleanSaveNpcs, type SaveNpcState } from '../worldNpcs'
import { cleanBattleRecord, type BattleRecord } from './state/battle'
import { cleanSaveFactionState, type SaveFactionState } from './factions'
import { cleanWorldEventRuntime, type WorldEventRuntime } from './worldEvents'
import { cleanMapAtmospheres, cleanSaveAtmosphere, type MapAtmospheres, type SaveAtmosphereState } from './weather'
import { cleanEnactedDecrees, type EnactedDecreeRecord } from './commandTable'
import { cleanStoryboardRun, type StoryboardRunState } from './storyboards/run'
import { cleanBeings, type BeingRecord } from './beings/being'
import { cleanWorldPulseState, type WorldPulseState } from './worldPulse'

export interface SaveRespawnPoint {
  map: string
  /** The map layer it is in. */
  layer: string
  at: Point
  placeKey?: string | null
  label: string
  setAt: number
  /** The way back each person had there, so waking there still leads out. */
  cameFrom?: Record<string, CameFrom[]>
}

export interface SaveCombatGrace {
  until: number
  map?: string
  avoidAt?: Point
  avoidRadiusPx?: number
}

export interface SaveCharacter {
  game: EntityRecord | null
  where: string
  /** Keys of the regions this character has entered, in the order found. */
  found?: string[]
}

/** The party in a save: its members, or every character in it while no party is set. */
export function partyMembers(save: GameSave): string[] {
  return save.party?.length ? save.party : Object.keys(save.characters)
}

/** Where an actor stands on the world's maps: on the first map that places them, where the save has them there, else where the map does. */
export function standingIn(save: GameSave | null, uses: readonly WorldMapUse[], actor: string): WorldSpot | null {
  for (const use of uses) {
    const here = save?.stand[use.map]?.[actor] ?? use.stand[actor]
    if (here) return { map: use.map, ...here }
  }
  return null
}

/** Records that these characters entered a region; anyone already knowing it is left as is. */
export function findRegion(save: GameSave, sheets: readonly string[], region: string): GameSave {
  let changed = false
  const characters = { ...save.characters }
  for (const sheet of sheets) {
    const c = characters[sheet]
    if (!c || c.found?.includes(region)) continue
    characters[sheet] = { ...c, found: [...(c.found ?? []), region] }
    changed = true
  }
  return changed ? { ...save, characters } : save
}

export type SaveRecord = Record<string, unknown> | null

export interface SaveLoadoutOverride {
  classId?: string | null
  abilities?: string[]
  items?: string[]
  buffs?: string[]
}

export interface SaveCreateOptions {
  player?: string | null
  companions?: string[]
  startingMap?: string | null
  startingPlace?: string | null
  /** Where on `startingMap` to start: a map layer and the point in it (from a spawn point or a click on the map). */
  startingAt?: MapSpot | null
  startingTime?: number
  premise?: string
  incitingIncident?: string
  tone?: string
  openingStoryboardIds?: string[]
  loadout?: Record<string, SaveLoadoutOverride>
}

export interface SaveMapLayerState {
  visible?: boolean
  /** The object's collision type while set ('' walks over it); unset uses the object's own. */
  collision?: string
}

export interface SaveSpawnerState {
  disabled?: boolean
}

export interface VoyageCourse {
  destinationMap: string
  /** The map layer of the destination map it lands in. */
  destinationLayer: string
  port: string
  portLabel: string
  map: string
  /** The map layer sailed through. */
  layer: string
  start: Point
  end: Point
  mode: string
  total: number
  done: number
  departedAt: number
}

export interface Voyage {
  vessel: string
  name: string
  aboard: string[]
  course: VoyageCourse | null
  region: string | null
  log: string[]
}

export interface VoyageView {
  crew: { actor: string; name: string; duty: string }[]
  voyage: Voyage
  hours: { done: number; total: number } | null
  canDisembark: boolean
  ports: { id: string; label: string }[]
}

export interface VoyageBeat {
  id: string
  vessel: string
  name: string
  map: string
  layer: string
  at: Point
  port: string
  region: string | null
  seconds: number
  remaining: number
  encounter: string | null
  lines: string[]
  boards: string[]
}

export interface VoyageStep {
  paused: boolean
  save: GameSave
  view: VoyageView | null
  lines: string[]
  arrived: boolean
  encounter: { eventId: string | null; title: string } | null
}

export interface PartySeat {
  seatId: string
  controls: string
}

export function seatsOf(save: Pick<GameSave, 'party' | 'seats'>): PartySeat[] {
  const taken = new Set<string>()
  const free = (id: string): string => {
    let n = 1
    let seatId = id
    while (taken.has(seatId)) seatId = `${id}#${++n}`
    taken.add(seatId)
    return seatId
  }
  const stored = (save.seats ?? []).filter((s) => (save.party ?? []).includes(s.controls))
  for (const s of stored) taken.add(s.seatId)
  return (save.party ?? []).map((member) => stored.find((s) => s.controls === member) ?? { seatId: free(member), controls: member })
}

export interface GameSave {
  voyageBeats?: VoyageBeat[]
  /** Each person's way back from where they are, the latest step last. Read through `wayBack` and `visitOf`. */
  cameFrom?: Record<string, CameFrom[]>
  interior?: InteriorVisit
  id: string
  name: string
  world: string
  almanacId?: string
  createdAt: number
  updatedAt: number
  clockId: string
  clock: ClockState
  npcs: Record<string, SaveNpcState | null>
  flags: Record<string, string | number | boolean>
  used: string[]
  /** Actor IDs belonging to the player's actual party (player + recruited companions). Non-party NPCs are NOT in `party`. */
  party?: string[]
  /** Who each player seat steers. Read through `seatsOf`: every party member has a seat, defaulting to steering itself. */
  seats?: PartySeat[]
  /** Vessels the party is aboard, keyed by the vessel body's uid, with any voyage under way. */
  voyages?: Record<string, Voyage>
  characters: Record<string, SaveCharacter>
  stand: Record<string, Record<string, Standing>>
  records: Record<string, Record<string, SaveRecord>>
  journeys: Record<string, JourneyEntry[]>
  board: WorldPost[]
  placed: Record<string, EntityRecord>
  thingFlags: Record<string, Record<string, string | number | boolean>>
  longRestAt?: number
  respawn?: SaveRespawnPoint | null
  combatGrace?: SaveCombatGrace | null
  battle?: BattleRecord | null
  eventStates?: Record<string, WorldEventRuntime>
  factions?: Record<string, SaveFactionState>
  mapLayers?: Record<string, Record<string, SaveMapLayerState>>
  spawnerStates?: Record<string, Record<string, SaveSpawnerState>>
  /** The World's weather and mood, for every map without its own. Ask `atmosphereAt` what a map has. */
  atmosphere?: SaveAtmosphereState
  /** The weather maps have of their own. */
  mapAtmospheres?: MapAtmospheres
  /** WorldPulse: append-only log of WorldBeats bridging Play View, Storyboards, World Sim, and Agents. */
  pulse?: WorldPulseState | null
  /** Storyboard IDs already completed in this save (for `once: true` triggers). */
  completedStoryboards?: string[]
  /** Storyboard runs that belong to this save and are paused or running, keyed by run id. */
  storyboardRuns?: Record<string, StoryboardRunState>
  /** Enacted Command Table decrees keyed by decree ID. */
  enactedDecrees?: Record<string, EnactedDecreeRecord>
  /** Unique things in this save (one record each) and where each one is, keyed by entity uid. */
  beings?: Record<string, BeingRecord>
}

export interface SaveMeta {
  id: string
  name: string
  world: string
  almanacId?: string
  updatedAt: number
  time: number
  characters: string[]
}

export interface WorldSaves {
  current: string | null
  saves: SaveMeta[]
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

const cleanPoint = (v: unknown): Point => ({ x: Number(obj(v).x) || 0, y: Number(obj(v).y) || 0 })

function cleanCourse(v: unknown): VoyageCourse | null {
  const c = obj(v)
  if (typeof c.port !== 'string' || typeof c.map !== 'string' || typeof c.layer !== 'string' || typeof c.destinationMap !== 'string' || typeof c.destinationLayer !== 'string') return null
  return { port: c.port, portLabel: String(c.portLabel ?? c.port), map: c.map, layer: c.layer, destinationMap: c.destinationMap, destinationLayer: c.destinationLayer, start: cleanPoint(c.start), end: cleanPoint(c.end), mode: String(c.mode ?? ''), total: Math.max(0, Number(c.total) || 0), done: Math.max(0, Number(c.done) || 0), departedAt: Number(c.departedAt) || 0 }
}

function cleanVoyages(v: unknown): Record<string, Voyage> | null {
  const out: Record<string, Voyage> = {}
  for (const [uid, raw] of Object.entries(obj(v))) {
    const r = obj(raw)
    if (typeof r.vessel !== 'string') continue
    out[uid] = {
      vessel: r.vessel,
      name: String(r.name ?? ''),
      aboard: Array.isArray(r.aboard) ? r.aboard.filter((a): a is string => typeof a === 'string') : [],
      course: cleanCourse(r.course),
      region: typeof r.region === 'string' ? r.region : null,
      log: Array.isArray(r.log) ? r.log.filter((l): l is string => typeof l === 'string').slice(-40) : []
    }
  }
  return Object.keys(out).length ? out : null
}
const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

export function cleanClockState(raw: unknown): ClockState {
  const c = obj(raw)
  return { time: Math.max(0, num(c.time, 0)) }
}

const isRecord = (c: unknown): c is EntityRecord => cleanEntityRecord(c) !== null

function cleanCharacters(raw: unknown): Record<string, SaveCharacter> {
  return Object.fromEntries(
    Object.entries(obj(raw)).map(([sheet, v]) => {
      const found = obj(v).found
      const regions = Array.isArray(found) ? [...new Set(found.filter((r): r is string => typeof r === 'string' && r !== ''))] : []
      return [sheet, { game: cleanEntityRecord(obj(v).game), where: str(obj(v).where), ...(regions.length ? { found: regions } : {}) }]
    })
  )
}

function cleanRecords(raw: unknown): Record<string, Record<string, SaveRecord>> {
  return Object.fromEntries(Object.entries(obj(raw)).map(([type, list]) => [type, Object.fromEntries(Object.entries(obj(list)).map(([key, v]) => [key, v === null ? null : obj(v)]))]))
}

function cleanJourneys(raw: unknown): Record<string, JourneyEntry[]> {
  return Object.fromEntries(Object.entries(obj(raw)).map(([sheet, list]) => [sheet, (Array.isArray(list) ? list : []).map(obj).filter((e) => typeof e.text === 'string').map((e) => ({ at: str(e.at), kind: e.kind as JourneyEntry['kind'], text: str(e.text) }))]))
}

function cleanBoard(raw: unknown): WorldPost[] {
  return (Array.isArray(raw) ? raw : []).map(obj).filter((p) => typeof p.message === 'string').map((p) => ({ at: str(p.at), author: str(p.author), to: str(p.to) || 'ALL', message: str(p.message), ...(p.edited === true ? { edited: true } : {}) }))
}

function cleanFlags(raw: unknown): Record<string, string | number | boolean> {
  const flags: Record<string, string | number | boolean> = {}
  for (const [k, f] of Object.entries(obj(raw))) if (typeof f === 'string' || typeof f === 'number' || typeof f === 'boolean') flags[k] = f
  return flags
}

function cleanRespawn(raw: unknown): SaveRespawnPoint | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = obj(raw)
  const map = str(v.map)
  const layer = str(v.layer)
  const at = obj(v.at)
  if (!map || !layer || typeof at.x !== 'number' || typeof at.y !== 'number') return null
  return {
    map,
    layer,
    at: { x: at.x, y: at.y },
    ...(str(v.placeKey) ? { placeKey: str(v.placeKey) } : {}),
    label: str(v.label) || map,
    setAt: num(v.setAt, 0),
    ...(v.cameFrom ? { cameFrom: cleanCameFrom(v.cameFrom) } : {})
  }
}

function cleanCombatGrace(raw: unknown): SaveCombatGrace | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = obj(raw)
  const until = num(v.until, 0)
  if (!(until > 0)) return null
  const av = obj(v.avoidAt)
  return {
    until,
    ...(str(v.map) ? { map: str(v.map) } : {}),
    ...(typeof av.x === 'number' && typeof av.y === 'number' ? { avoidAt: { x: av.x, y: av.y } } : {}),
    ...(typeof v.avoidRadiusPx === 'number' && Number.isFinite(v.avoidRadiusPx) ? { avoidRadiusPx: v.avoidRadiusPx } : {})
  }
}

/** A stored save an earlier Seven wrote (its positions name no map layer, or the party had one way back between them): read as it is, where people are would be lost. */
export function isEarlierSave(raw: unknown): boolean {
  const v = obj(raw)
  const bare = (spot: unknown): boolean => 'at' in obj(spot) && !str(obj(spot).layer)
  return bare(v.respawn) || Boolean(str(obj(v.placeVisit).map)) || Object.values(obj(v.stand)).some((stand) => Object.values(obj(stand)).some(bare))
}

export function cleanSave(raw: unknown, id: string): GameSave {
  const v = obj(raw)
  const flags = cleanFlags(v.flags)
  const respawn = cleanRespawn(v.respawn)
  const combatGrace = cleanCombatGrace(v.combatGrace)
  const atmosphere = cleanSaveAtmosphere(v.atmosphere)
  const mapAtmospheres = cleanMapAtmospheres(v.mapAtmospheres)
  const enactedDecrees = cleanEnactedDecrees(v.enactedDecrees)
  const beings = cleanBeings(v.beings)
  const voyages = cleanVoyages(v.voyages)
  const storyboardRuns = Object.fromEntries(
    Object.values(obj(v.storyboardRuns))
      .map(cleanStoryboardRun)
      .filter((r): r is StoryboardRunState => r !== null)
      .map((r) => [r.id, r] as const)
  )
  const completedStoryboards = Array.isArray(v.completedStoryboards)
    ? [...new Set(v.completedStoryboards.filter((s): s is string => typeof s === 'string' && Boolean(s.trim())))]
    : []
  return {
    id,
    name: typeof v.name === 'string' && v.name.trim() ? v.name.trim() : id,
    world: str(v.world),
    ...(str(v.almanacId) ? { almanacId: str(v.almanacId) } : {}),
    createdAt: num(v.createdAt, 0),
    updatedAt: num(v.updatedAt, 0),
    clockId: str(v.clockId),
    clock: cleanClockState(v.clock),
    ...(typeof v.longRestAt === 'number' ? { longRestAt: v.longRestAt } : {}),
    ...(respawn ? { respawn } : {}),
    ...(combatGrace ? { combatGrace } : {}),
    ...(cleanBattleRecord(v.battle) ? { battle: cleanBattleRecord(v.battle) } : {}),
    ...(v.eventStates && typeof v.eventStates === 'object' && !Array.isArray(v.eventStates)
      ? {
          eventStates: Object.fromEntries(
            Object.entries(v.eventStates as Record<string, unknown>)
              .map(([k, val]) => [k, cleanWorldEventRuntime(val)] as const)
              .filter((e): e is [string, WorldEventRuntime] => Boolean(e[1]))
          )
        }
      : {}),
    ...(v.factions && typeof v.factions === 'object' && !Array.isArray(v.factions)
      ? {
          factions: Object.fromEntries(
            Object.entries(v.factions as Record<string, unknown>)
              .map(([k, val]) => [k, cleanSaveFactionState(val)] as const)
              .filter((e): e is [string, SaveFactionState] => Boolean(e[1]))
          )
        }
      : {}),
    ...(v.mapLayers && typeof v.mapLayers === 'object' && !Array.isArray(v.mapLayers)
      ? { mapLayers: v.mapLayers as GameSave['mapLayers'] }
      : {}),
    ...(v.spawnerStates && typeof v.spawnerStates === 'object' && !Array.isArray(v.spawnerStates)
      ? { spawnerStates: v.spawnerStates as GameSave['spawnerStates'] }
      : {}),
    ...(atmosphere ? { atmosphere } : {}),
    ...(Object.keys(mapAtmospheres).length ? { mapAtmospheres } : {}),
    ...(completedStoryboards.length ? { completedStoryboards } : {}),
    ...(Object.keys(storyboardRuns).length ? { storyboardRuns } : {}),
    ...(enactedDecrees ? { enactedDecrees } : {}),
    ...(beings ? { beings } : {}),
    ...(v.pulse ? { pulse: cleanWorldPulseState(v.pulse) } : {}),
    npcs: cleanSaveNpcs(v.npcs),
    flags,
    used: Array.isArray(v.used) ? v.used.filter((u): u is string => typeof u === 'string') : [],
    ...(Array.isArray(v.party) ? { party: v.party.filter((p): p is string => typeof p === 'string' && Boolean(p.trim())) } : {}),
    voyageBeats: Array.isArray(v.voyageBeats) ? v.voyageBeats.filter(b => b && typeof b.id === 'string' && Array.isArray(b.boards) && Array.isArray(b.lines)) : [],
    cameFrom: cleanCameFrom(v.cameFrom),
    interior: cleanInterior(v.interior),
    ...(voyages ? { voyages } : {}),
    ...(Array.isArray(v.seats) ? { seats: v.seats.map((s) => obj(s)).filter((s): s is Record<string, unknown> & PartySeat => typeof s.seatId === 'string' && typeof s.controls === 'string').map((s) => ({ seatId: s.seatId, controls: s.controls })) } : {}),
    characters: cleanCharacters(v.characters),
    stand: Object.fromEntries(Object.entries(obj(v.stand)).map(([map, s]) => [map, cleanStand(s)])),
    records: cleanRecords(v.records),
    journeys: cleanJourneys(v.journeys),
    board: cleanBoard(v.board),
    thingFlags: Object.fromEntries(Object.entries(obj(v.thingFlags)).map(([key, f]) => [key, cleanFlags(f)])),
    placed: Object.fromEntries(Object.entries(obj(v.placed)).filter((e): e is [string, EntityRecord] => isRecord(e[1])))
  }
}

export function saveMeta(save: GameSave): SaveMeta {
  return {
    id: save.id,
    name: save.name,
    world: save.world,
    ...(save.almanacId ? { almanacId: save.almanacId } : {}),
    updatedAt: save.updatedAt,
    time: save.clock.time,
    characters: Object.keys(save.characters)
  }
}
