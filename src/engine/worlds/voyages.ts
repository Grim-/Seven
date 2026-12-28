import { interactionPoint } from '@shared/game/components/InteractionPoint'
import { Locomotion, Vessel, planTravel, recordHealth, transitDistance } from '@shared/game/components'
import { GameEntity } from '@shared/game/core'
import { conditionsHold } from '@shared/game/rules'
import { beingOf, moveBeing, onMap, presenceOf } from '@shared/game/beings'
import { type GameSave, type Voyage, type VoyageStep, type VoyageView } from '@shared/game/save'
import { validatePoint } from './placeBeing'
import { storyboards } from './storyboards'
import { gameCatalog } from '../../modules/game/characters'
import { worldEvents } from './events'
import { crossTo } from './crossing'
import { crewOf } from './interiors'
import { saveInPlay } from './playLayer'
import { saves } from './saves'
import { actorScope } from './scope'
import { WorldError } from './store'
import { advanceWorldTime } from './time'
import { resolveActorZoneStack } from './zoneTick'

const BOARD_REACH = 240

function playing(world: string): GameSave {
  const save = saveInPlay(world, true)
  if (!save) throw new WorldError('There is no game in play for this world.')
  return save
}

function ship(save: GameSave, uid: string) {
  const being = beingOf(save, uid)
  const spot = presenceOf(being?.presence)?.spot?.()
  if (!being || !spot) throw new WorldError('The vessel is not on a map.')
  const body = GameEntity.fromRecord(being.entity, gameCatalog())
  const vessel = body.comp(Vessel)
  if (!vessel) throw new WorldError('That being is not a vehicle.')
  body.scope = actorScope(save, uid)
  return { body, vessel, spot }
}

function withVoyage(save: GameSave, uid: string, voyage: Voyage | null): GameSave {
  const { [uid]: _old, ...rest } = save.voyages ?? {}
  return { ...save, voyages: voyage ? { ...rest, [uid]: voyage } : rest }
}

const logged = (voyage: Voyage, ...lines: string[]): Voyage => ({ ...voyage, log: [...voyage.log, ...lines].slice(-40) })

function voyageOf(save: GameSave, uid: string): Voyage {
  const voyage = save.voyages?.[uid]
  if (!voyage || save.interior?.host !== uid) throw new WorldError('The party is not aboard that vessel.')
  return voyage
}

function docks(body: GameEntity, vessel: Vessel): boolean {
  return conditionsHold(vessel.dockAt, body, body.uid + ':dock')
}

function assignedCrew(save: GameSave, vessel: Vessel, uid: string) {
  const catalog = gameCatalog()
  return vessel.crew.flatMap(member => {
    const person = beingOf(save, member.actor)
    const location = presenceOf(person?.presence)
    if (!person || !location?.deckSpot || location.container() !== uid) return []
    const health = recordHealth(person.entity, catalog)
    return [{ actor: member.actor, name: person.entity.name, duty: member.duty, ready: !health || health.cur > 0 }]
  })
}

function viewOf(save: GameSave, voyage: Voyage): VoyageView {
  const course = voyage.course
  const { body, vessel, spot } = ship(save, voyage.vessel)
  return {
    voyage,
    crew: assignedCrew(save, vessel, voyage.vessel),
    hours: course ? { done: course.done / 3600, total: course.total / 3600 } : null,
    canDisembark: !course && docks(body, vessel),
    ports: vessel.ports.flatMap(p => {
      const dest = p.destination
      if (!dest || (dest.map === spot.map && dest.layer === spot.layer && dest.at.x === spot.at.x && dest.at.y === spot.at.y)) return []
      return [{ id: p.uid, label: p.title }]
    })
  }
}

export function currentVoyage(world: string): VoyageView | null {
  const save = saveInPlay(world, false)
  if (!save) return null
  const voyage = save.interior && save.voyages?.[save.interior.host]
  return voyage ? viewOf(save, voyage) : null
}

export function boardVessel(world: string, uid: string): GameSave {
  const save = playing(world)
  const { body, vessel, spot } = ship(save, uid)
  if (save.voyages?.[uid]) throw new WorldError('The party is already aboard.')
  if (!vessel.interiorMap) throw new WorldError('It has no deck to stand on.')
  const crew = crewOf(save)
  if (!crew.length) throw new WorldError('There is no party to board.')
  const staff = assignedCrew(save, vessel, uid)
  if (crew.length + staff.length > vessel.capacity) throw new WorldError(`Only ${vessel.capacity} fit aboard.`)
  const entrance = interactionPoint(spot.at, body.comps, 'board')
  const leader = Object.entries(save.stand[spot.map] ?? {}).find(([who]) => who === crew[0])?.[1]
  if (!leader || Math.hypot(leader.at.x - entrance.x, leader.at.y - entrance.y) > BOARD_REACH) throw new WorldError('Walk up to it first.')
  const name = body.name
  const deck = vessel.interior
  if (!deck) throw new WorldError('Choose a boarding spawn.')
  validatePoint(world, deck)
  crossTo(world, { who: crew, to: { type: 'aboard', host: uid }, by: name }, {
    also: (boarded) => {
      const aboard = boarded.interior?.members ?? []
      return withVoyage(boarded, uid, { vessel: uid, name, aboard, course: null, region: null, log: [`Boarded ${name}.`] })
    }
  })
  return playing(world)
}

export function setSail(world: string, uid: string, port: string): GameSave {
  const save = playing(world)
  const voyage = voyageOf(save, uid)
  const { body, vessel, spot } = ship(save, uid)
  if (voyage.course) throw new WorldError(`Already sailing for ${voyage.course.portLabel}.`)
  const ready = assignedCrew(save, vessel, uid).filter(member => member.ready)
  if (ready.length < vessel.crewRequired) throw new WorldError('Not enough assigned crew are fit to depart.')
  const harbour = vessel.port(port)
  if (!harbour) throw new WorldError('It does not sail there.')
  const destination = harbour.destination
  if (!destination || destination.map === vessel.interiorMap) throw new WorldError('Choose a valid exterior destination.')
  validatePoint(world, destination)
  const end = destination.at
  const transfer = destination.map !== spot.map || destination.layer !== spot.layer
  const distance = transfer ? transitDistance(harbour.passageSeconds) : Math.hypot(end.x - spot.at.x, end.y - spot.at.y)
  if (!distance) throw new WorldError('Already at that port.')
  const arrival = resolveActorZoneStack(save, uid, destination)?.terrain ?? null
  const landing = planTravel([body], 0, arrival, save.flags, true)
  if (typeof landing === 'string') throw new WorldError(landing)
  if (!body.comp(Locomotion)) throw new WorldError('This vessel has no means of travel.')
  const terrain = resolveActorZoneStack(save, uid, spot)?.terrain ?? null
  const plan = planTravel([body], distance, terrain, save.flags)
  if (typeof plan === 'string') throw new WorldError(plan)
  const course = { port, portLabel: harbour.title, map: spot.map, layer: spot.layer, destinationMap: destination.map, destinationLayer: destination.layer, start: spot.at, end, mode: plan.mode, total: Math.max(1, Math.round(plan.seconds)), done: 0, departedAt: save.clock.time }
  const hours = Math.max(1, Math.round(course.total / 3600))
  return saves.write(withVoyage(save, uid, logged({ ...voyage, course }, `Set out for ${harbour.title}, about ${hours} hour${hours === 1 ? '' : 's'} away.`)))
}

export function advanceVoyage(world: string, uid: string): VoyageStep {
  return voyageSegment(playing(world), uid, Infinity)
}

export function voyageSegment(save: GameSave, uid: string, limit: number): VoyageStep {
  const world = save.world
  const voyage = voyageOf(save, uid)
  const course = voyage.course
  if (!course) throw new WorldError(`${voyage.name} is not under way.`)
  const { vessel, body } = ship(save, uid)
  const step = Math.min(limit, vessel.segmentSeconds, course.total - course.done)
  const done = course.done + step
  validatePoint(world, { map: course.destinationMap, layer: course.destinationLayer, at: course.end })
  const arrived = done >= course.total
  const transfer = course.map !== course.destinationMap || course.layer !== course.destinationLayer
  const map = arrived ? course.destinationMap : course.map
  const layer = arrived ? course.destinationLayer : course.layer
  const t = done / course.total
  let at = course.start
  if (arrived) at = course.end
  else if (!transfer) at = {
    x: course.start.x + (course.end.x - course.start.x) * t,
    y: course.start.y + (course.end.y - course.start.y) * t
  }
  const terrain = resolveActorZoneStack(save, uid, { map, layer, at })?.terrain ?? null
  const passage = planTravel([body], 0, terrain, save.flags, done >= course.total)
  if (typeof passage === 'string') throw new WorldError(passage)
  advanceWorldTime(save.id, step, 'voyage', voyage.aboard)
  const latest = saves.get(save.id)
  const lines: string[] = []
  const stack = resolveActorZoneStack(latest, uid, { map, layer, at })
  const region = stack?.regionKey ?? null
  if (region && region !== voyage.region) lines.push(`Entered ${stack?.regionName ?? region}.`)
  let encounter: VoyageStep['encounter'] = null
  const chance = ((stack?.encounters?.chancePerHour ?? 0) / 100) * (step / 3600)
  if (chance > 0 && Math.random() < chance) {
    const id = stack?.encounters?.ambushEventId ?? ''
    const ev = id ? worldEvents.list(world).find((e) => e.id === id && e.status !== 'resolved') ?? null : null
    if (ev?.status === 'dormant') worldEvents.setStatus(ev.id, 'active', world)
    encounter = { eventId: ev?.id ?? null, title: ev?.title ?? `Something approaches ${voyage.name}` }
    lines.push(`${encounter.title}!`)
  }
  if (arrived) lines.push(`Arrived at ${course.portLabel}.`)
  const events = [{ on: 'voyage_segment', ref: uid }]
  if (region && region !== voyage.region) events.push({ on: 'enter_region', ref: region })
  if (arrived) events.push({ on: 'arrive', ref: vessel.port(course.port)?.destination?.place || course.port })
  const boards = storyboards.list(world).filter(board =>
    (board.trigger.once === false || !latest.completedStoryboards?.includes(board.id)) &&
    events.some(e => e.on === board.trigger.on && (!board.trigger.refId || board.trigger.refId === e.ref))
  ).map(board => board.id)
  const beat = {
    id: crypto.randomUUID(), vessel: uid, name: voyage.name, map, layer, at, port: course.portLabel,
    seconds: step, remaining: course.total - done, region, encounter: encounter?.title ?? null, lines, boards
  }
  const next = logged({ ...voyage, region, course: arrived ? null : { ...course, done } }, ...lines)
  const current = saves.get(save.id)
  const moved = moveBeing(current, uid, onMap({ map, layer, at }))
  const out = saves.write(withVoyage({ ...moved, voyageBeats: [...(current.voyageBeats ?? []), beat] }, uid, next))
  const paused = arrived || !!encounter || boards.length > 0
  return { save: out, view: viewOf(out, next), lines, arrived, encounter, paused }
}

export function disembark(world: string, uid: string): GameSave {
  const save = playing(world)
  const voyage = voyageOf(save, uid)
  if (voyage.course) throw new WorldError(`${voyage.name} is still under way.`)
  const { body, vessel } = ship(save, uid)
  if (!docks(body, vessel)) throw new WorldError('There is nowhere to go ashore here.')
  crossTo(world, { who: save.interior?.members ?? voyage.aboard, to: { type: 'back' }, by: voyage.name })
  return playing(world)
}
