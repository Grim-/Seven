import { voyageSegment } from './voyages'
import { Buffs, Health, Inventory } from '@shared/game/components'
import { BUFF_TEMPLATES, catalogFrom } from '@shared/game/defs'
import { dawnsBetween, GameEntity, type TimeDef } from '@shared/game/core'
import { longRest as dndLongRest, spendHitDice } from '@shared/dnd'
import type { GameSave, SaveRespawnPoint } from '@shared/game/save'
import type { Point } from '@shared/shapes'
import { advanceCharacters, signalCharacters } from '../../modules/game/characters'
import { gameDefs } from '../../modules/game/store'
import { almanacs } from '../almanac/store'
import { findSheet, getSheet, setDnd, setGame } from '../library/sheets'
import { noteFailure } from '../util/report'
import { saves } from './saves'
import { worldEvents } from './events'
import { wakeMapSpawners } from './spawners'
import { sweepDeadNpcs } from './mortality'
import { resolveActorZoneStack, tickZoneAuras } from './zoneTick'
import { assertOutOfCombat } from './battleGate'
import { actorScope } from './scope'
import { WorldError, worlds } from './store'
import { npcs } from './npcs'
import { rollDie } from '@shared/storyRolls'

export interface RestOptions {
  kind: 'short' | 'long'
  sheets?: string[]
  hitDice?: Record<string, number>
  safe?: boolean
  setRespawn?: boolean
  label?: string
  map?: string
  placeKey?: string | null
  at?: Point
  costGold?: number
  wellRestedBuff?: string
  ambushChance?: number
  ambushModifier?: number
}

export interface RestResult {
  interrupted?: boolean
  save: GameSave
  ambushed: boolean
  ambushEventId: string | null
  ambushEventTitle: string | null
  wellRestedApplied: boolean
  respawnSet: boolean
  message: string
}

export function syncAlmanacs(save: GameSave): void {
  for (const alm of almanacs.list().filter((a) => a.saveId === save.id || (!a.saveId && a.worldId === save.world))) {
    if (save.clock.time <= alm.currentTime) continue
    try {
      almanacs.advanceClock(alm.id, 0, save.clock.time)
    } catch (err) {
      noteFailure(err, 'almanac', 'Could not sync save clock to Almanac')
    }
  }
}

export function findClock(save: GameSave): TimeDef | null {
  const cat = catalogFrom(gameDefs.catalog())
  return cat.time(save.clockId) ?? cat.times()[0] ?? null
}

export function clockOf(save: GameSave): TimeDef {
  const def = findClock(save)
  if (!def) throw new WorldError('There is no clock to move on.')
  return def
}

export function advanceWorldTime(
  id: string,
  seconds: number,
  source: string,
  sheets: string[],
  opts?: { skipTurnSignals?: boolean }
): GameSave {
  if (!(seconds > 0)) throw new WorldError('Time can only move forward.')
  const save = saves.get(id)
  const def = clockOf(save)
  const from = save.clock.time
  advanceCharacters(sheets, {
    from,
    seconds,
    roundSeconds: def.roundSeconds,
    dawns: dawnsBetween(def.clock, def.dawnHour, from, from + seconds),
    source,
    skipTurnSignals: opts?.skipTurnSignals
  }, (sheet) => actorScope(save, sheet, from + seconds))
  const saved = saves.writeClock(id, save.clockId || def.id, { time: from + seconds })
  syncAlmanacs(saved)
  try {
    tickZoneAuras(saved, sheets, from, from + seconds)
  } catch (err) {
    noteFailure(err, 'worlds', 'Could not evaluate zone auras after advancing time')
  }
  let latest = saved
  try {
    const swept = sweepDeadNpcs(saved, { catalog: catalogFrom(gameDefs.catalog()) })
    if (swept.changed) {
      latest = saves.write(swept.save)
      if (swept.removed.length > 0) npcs.emit('changed', latest.world)
    }
  } catch (err) {
    noteFailure(err, 'worlds', 'Could not sweep decayed corpses after advancing time')
  }
  try {
    worldEvents.checkTriggers(latest.world)
  } catch (err) {
    noteFailure(err, 'worlds', 'Could not evaluate world event triggers after advancing time')
  }
  return latest
}


function resolvePartySheets(save: GameSave, explicit?: string[]): string[] {
  if (explicit?.length) return explicit
  if (save.party?.length) return save.party
  return Object.keys(save.characters)
}

function resolveRestLocation(
  save: GameSave,
  sheets: string[],
  opts: RestOptions
): { map: string; at: Point; placeKey: string | null } | null {
  const leader = sheets[0] ?? save.party?.[0] ?? Object.keys(save.characters)[0]
  if (opts.map && opts.at) {
    return { map: opts.map, at: opts.at, placeKey: opts.placeKey ?? null }
  }
  const targetMap = opts.map || Object.keys(save.stand).find((m) => leader && save.stand[m]?.[leader]) || worlds.mapUses(save.world)[0]?.map || ''
  if (!targetMap) return null
  const standAt = leader ? save.stand[targetMap]?.[leader]?.at : undefined
  const at = opts.at ?? standAt ?? { x: 400, y: 300 }
  return { map: targetMap, at, placeKey: opts.placeKey ?? null }
}

function spendPartyGold(save: GameSave, sheets: string[], costGold: number): void {
  if (!(costGold > 0)) return
  const cat = catalogFrom(gameDefs.catalog())
  for (const id of sheets) {
    const resolved = findSheet(id, save.world) ?? id
    const s = getSheet(resolved)
    if (!s.game) continue
    const ent = GameEntity.fromRecord(s.game, cat)
    const bag = ent.comp(Inventory)
    if (bag && bag.gold >= costGold) {
      bag.changeGold(-costGold)
      setGame(s.id, ent.toRecord())
      return
    }
  }
  throw new WorldError(`Not enough gold (needs ${costGold} GP).`)
}

function reviveAndBuffOnRest(
  save: GameSave,
  sheets: string[],
  kind: 'short' | 'long',
  wellRestedBuffId: string
): boolean {
  const cat = catalogFrom(gameDefs.catalog())
  const buffTpl = wellRestedBuffId ? cat.template(BUFF_TEMPLATES, wellRestedBuffId) : null
  let applied = false

  for (const id of sheets) {
    const resolved = findSheet(id, save.world) ?? id
    const s = getSheet(resolved)
    if (!s.game) continue
    const ent = GameEntity.fromRecord(s.game, cat)
    ent.start()
    try {
      let dirty = false
      const health = ent.comp(Health)
      if (kind === 'long' && health && (health.isDead || health.get() <= 0)) {
        health.revive(1)
        dirty = true
      }
      if (kind === 'long' && buffTpl) {
        const buffs = ent.comp(Buffs)
        if (buffs) {
          buffs.apply({ ...buffTpl, type: 'buff', id: wellRestedBuffId }, ent, 'rest_point')
          applied = true
          dirty = true
        }
      }
      if (dirty) setGame(s.id, ent.toRecord())
    } finally {
      ent.stop()
    }
  }
  return applied
}

function findCampAmbushEvent(worldId: string, mapId?: string, placeKey?: string | null) {
  const all = worldEvents.list(worldId)
  const tagged = all.filter((ev) => {
    if (ev.status === 'resolved') return false
    const hasTag = ev.tags.some((t) => t.toLowerCase() === 'camp_ambush' || t.toLowerCase() === 'ambush')
    if (!hasTag) return false
    if (ev.scope.level === 'global') return true
    if (ev.scope.level === 'map' && mapId && ev.scope.refId === mapId) return true
    if (ev.scope.level === 'place' && placeKey && ev.scope.refId === placeKey) return true
    return ev.scope.level === 'area'
  })
  return tagged.find((e) => e.status === 'dormant') ?? tagged[0] ?? null
}

function restTime(id: string, seconds: number, source: string, sheets: string[]): RestResult | null {
  let remaining = seconds
  while (remaining > 0) {
    const save = saves.get(id)
    const trip = save.interior && save.voyages?.[save.interior.host]
    if (!trip?.course) {
      advanceWorldTime(id, remaining, source, sheets)
      break
    }
    const step = voyageSegment(save, trip.vessel, remaining)
    remaining -= step.save.clock.time - save.clock.time
    if (step.paused && (remaining > 0 || step.encounter)) {
      return {
        save: step.save, ambushed: !!step.encounter, ambushEventId: step.encounter?.eventId ?? null,
        ambushEventTitle: step.encounter?.title ?? null, wellRestedApplied: false, respawnSet: false,
        interrupted: true, message: step.lines.join(' ') || 'The voyage interrupted your rest.'
      }
    }
    if (step.save.clock.time <= save.clock.time) throw new WorldError('The voyage did not advance.')
  }
  return null
}

export function performRest(id: string, opts: RestOptions): RestResult {
  const initial = saves.get(id)
  assertOutOfCombat(initial, opts.kind === 'long' ? 'take a long rest' : 'take a short rest')
  const sheets = resolvePartySheets(initial, opts.sheets)
  const timeDef = clockOf(initial)

  const loc = resolveRestLocation(initial, sheets, opts)
  const leaderSheet = sheets[0] ?? initial.party?.[0] ?? Object.keys(initial.characters)[0] ?? ''
  const zoneStack = leaderSheet
    ? resolveActorZoneStack(initial, leaderSheet, loc ? { map: loc.map, at: loc.at, placeKey: loc.placeKey } : undefined)
    : null
  const effectiveSafe = opts.safe === true || (opts.safe === undefined && Boolean(zoneStack?.safety?.safeForRest))
  const effectiveSetRespawn = opts.setRespawn ?? Boolean(zoneStack?.safety?.setsRespawn)

  if (opts.kind === 'long') {
    const wait = longRestIn(initial)
    if (wait > 0 && !effectiveSafe) {
      throw new WorldError(`A long rest is possible again in ${Math.ceil(wait / 3600)} h.`)
    }
  }

  const costGold = Math.max(0, Math.round(opts.costGold ?? 0))
  if (costGold > 0) spendPartyGold(initial, sheets, costGold)

  // Unsafe camp rest rolls an ambush check before completing rest
  if (!effectiveSafe) {
    const zoneCampPct =
      zoneStack?.encounters?.chanceOnCamp ??
      zoneStack?.safety?.ambushChancePct ??
      null
    const baseChance =
      opts.ambushChance ??
      (zoneCampPct !== null ? zoneCampPct / 100 : (opts.kind === 'long' ? 0.35 : 0.15))
    const modifier = Math.max(0, opts.ambushModifier ?? 1)
    const effectiveChance = Math.max(0, Math.min(1, baseChance * modifier))
    if (effectiveChance > 0 && Math.random() < effectiveChance) {
      const partialSeconds = Math.max(
        timeDef.roundSeconds || 6,
        Math.round((opts.kind === 'long' ? timeDef.longRestSeconds : timeDef.shortRestSeconds) * 0.4)
      )
      const interrupted = restTime(id, partialSeconds, 'camp_ambush', sheets)
      if (interrupted) return interrupted
      const explicitAmbushId = zoneStack?.encounters?.ambushEventId || ''
      const explicitAmbush = explicitAmbushId
        ? worldEvents.list(initial.world).find((e) => e.id === explicitAmbushId && e.status !== 'resolved') ?? null
        : null
      const ambushEv = explicitAmbush ?? findCampAmbushEvent(initial.world, loc?.map, loc?.placeKey)
      if (ambushEv) {
        if (ambushEv.status === 'dormant') worldEvents.setStatus(ambushEv.id, 'active', initial.world)
        return {
          save: saves.get(id),
          ambushed: true,
          ambushEventId: ambushEv.id,
          ambushEventTitle: ambushEv.title,
          wellRestedApplied: false,
          respawnSet: false,
          message: `Camp ambush! "${ambushEv.title}" interrupted your ${opts.kind} rest.`
        }
      }
      return {
        save: saves.get(id),
        ambushed: true,
        ambushEventId: null,
        ambushEventTitle: null,
        wellRestedApplied: false,
        respawnSet: false,
        message: `Something stirred in the dark — your ${opts.kind} rest was interrupted before you could finish.`
      }
    }
  }

  if (opts.kind === 'short') {
    const interrupted = restTime(id, timeDef.shortRestSeconds, 'short_rest', sheets)
    if (interrupted) return interrupted
    signalCharacters(sheets, 'OnShortRest')
    for (const [sheet, count] of Object.entries(opts.hitDice ?? {})) {
      const s = getSheet(sheet)
      if (s.dnd && count > 0) setDnd(s.id, { ...s.dnd, ...spendHitDice(s.dnd, count, rollDie) })
    }
    const updated = saves.get(id)
    return {
      save: updated,
      ambushed: false,
      ambushEventId: null,
      ambushEventTitle: null,
      wellRestedApplied: false,
      respawnSet: false,
      message: 'Short rest completed.'
    }
  }

  // Long rest
  const wellRestedBuff =
    opts.wellRestedBuff !== undefined
      ? opts.wellRestedBuff
      : (zoneStack?.safety?.wellRestedBuff || (effectiveSafe ? 'well_rested' : ''))
  const interrupted = restTime(id, timeDef.longRestSeconds, 'long_rest', sheets)
  if (interrupted) return interrupted
  const wellRestedApplied = reviveAndBuffOnRest(saves.get(id), sheets, 'long', wellRestedBuff)
  signalCharacters(sheets, 'OnLongRest')
  for (const sheet of sheets) {
    const s = getSheet(sheet)
    if (s.dnd) setDnd(s.id, { ...s.dnd, ...dndLongRest(s.dnd) })
  }

  let respawnSet = false
  const respawn: SaveRespawnPoint | null =
    effectiveSetRespawn && loc
      ? {
          map: loc.map,
          at: loc.at,
          placeKey: loc.placeKey,
          label: opts.label?.trim() || loc.placeKey || loc.map,
          setAt: saves.get(id).clock.time
        }
      : null

  const rested = saves.change(id, (v) => ({
    ...v,
    longRestAt: v.clock.time,
    ...(respawn ? { respawn } : {})
  }))
  if (respawn) respawnSet = true

  for (const use of worlds.mapUses(rested.world)) {
    try {
      wakeMapSpawners(rested.world, use.map, false)
    } catch (err) {
      noteFailure(err, 'worlds', `Could not wake spawners after rest on ${use.map}`)
    }
  }

  const finalSave = saves.get(id)
  const extras = [
    wellRestedApplied ? 'Well Rested granted' : '',
    respawnSet && respawn ? `Respawn set to ${respawn.label}` : ''
  ].filter(Boolean)
  return {
    save: finalSave,
    ambushed: false,
    ambushEventId: null,
    ambushEventTitle: null,
    wellRestedApplied,
    respawnSet,
    message: extras.length ? `Long rest completed (${extras.join(' · ')}).` : 'Long rest completed.'
  }
}

export function shortRest(id: string, sheets: string[], hitDice: Record<string, number>): GameSave {
  return performRest(id, { kind: 'short', sheets, hitDice, safe: true }).save
}

export function longRestIn(save: GameSave): number {
  return save.longRestAt === undefined ? 0 : Math.max(0, save.longRestAt + clockOf(save).longRestGapSeconds - save.clock.time)
}

export function longRest(id: string, sheets: string[]): GameSave {
  return performRest(id, { kind: 'long', sheets, safe: true }).save
}
