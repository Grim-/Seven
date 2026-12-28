import { isNode, paramsOf, type Converted, type Node } from './pieceLists'

/** Positions as released versions stored them: a map and a point. Every one now names the map layer it is in too. */

/** The map layer a position on a map from before map layers is in. */
export type LayerOfMap = (map: string) => string

const isPoint = (v: unknown): v is Node => isNode(v) && Number.isFinite(v.x) && Number.isFinite(v.y)
const text = (v: unknown): string => (typeof v === 'string' ? v : '')

/** A record of where something is on a map, its layer not named yet: `{ map, at }`. */
const isBareSpot = (v: Node): boolean => Boolean(text(v.map)) && isPoint(v.at) && !text(v.layer)

/** Every `{ map, at }` anywhere in a stored value, with the map layer it is in. */
export function layeredSpots(value: unknown, layerOf: LayerOfMap): Converted {
  if (Array.isArray(value)) {
    let count = 0
    const out = value.map((v) => {
      const r = layeredSpots(v, layerOf)
      count += r.count
      return r.value
    })
    return { value: out, count }
  }
  if (!isNode(value)) return { value, count: 0 }
  const bare = isBareSpot(value)
  let count = bare ? 1 : 0
  const out: Node = {}
  for (const [key, v] of Object.entries(value)) {
    const r = layeredSpots(v, layerOf)
    count += r.count
    out[key] = r.value
  }
  return { value: bare ? { ...out, layer: layerOf(text(value.map)) } : out, count }
}

/** Who stands on one map, each in its map layer. What was written on a standing (play text) is no longer kept: `written` names whose it was. */
export function layeredStand(stand: unknown, layer: string): Converted & { written: string[] } {
  if (!isNode(stand)) return { value: stand, count: 0, written: [] }
  let count = 0
  const written: string[] = []
  const value = Object.fromEntries(
    Object.entries(stand).map(([who, at]) => {
      if (!isNode(at) || text(at.layer) || !isPoint(at.at)) return [who, at]
      count++
      if (text(at.actions).trim() || text(at.decisions).trim()) written.push(who)
      return [who, { layer, at: at.at }]
    })
  )
  return { value, count, written }
}

function layeredStands(stands: unknown, layerOf: LayerOfMap): Converted & { written: string[] } {
  if (!isNode(stands)) return { value: stands, count: 0, written: [] }
  let count = 0
  const written: string[] = []
  const value = Object.fromEntries(
    Object.entries(stands).map(([map, stand]) => {
      const r = layeredStand(stand, layerOf(map))
      count += r.count
      written.push(...r.written)
      return [map, r.value]
    })
  )
  return { value, count, written }
}

/** The deck a vessel's body has inside it (its Vessel piece's `interior`), by map; '' when it has none. */
function deckOf(being: unknown): string {
  const comps = isNode(being) && isNode(being.entity) && Array.isArray(being.entity.comps) ? being.entity.comps : []
  for (const c of comps) {
    if (!isNode(c) || c.type !== 'vessel') continue
    const interior = paramsOf(c).interior
    if (isNode(interior) && text(interior.map)) return text(interior.map)
  }
  return ''
}

function layeredBeings(beings: unknown, layerOf: LayerOfMap): Converted {
  if (!isNode(beings)) return { value: beings, count: 0 }
  let count = 0
  const value = Object.fromEntries(
    Object.entries(beings).map(([uid, being]) => {
      const presence = isNode(being) ? being.presence : null
      if (!isNode(being) || !isNode(presence) || presence.type !== 'aboard' || !isPoint(presence.at) || text(presence.layer)) return [uid, being]
      const deck = deckOf(beings[text(presence.vessel)])
      if (!deck) return [uid, being]
      count++
      return [uid, { ...being, presence: { ...presence, layer: layerOf(deck) } }]
    })
  )
  return { value, count }
}

/** A part of a save on one map with its layer named, unless it already is. */
function placedOn(part: unknown, layerOf: LayerOfMap, extra: (part: Node) => Node = () => ({})): Converted {
  if (!isNode(part) || !text(part.map) || text(part.layer)) return { value: part, count: 0 }
  return { value: { ...part, layer: layerOf(text(part.map)), ...extra(part) }, count: 1 }
}

function layeredVoyages(voyages: unknown, layerOf: LayerOfMap): Converted {
  if (!isNode(voyages)) return { value: voyages, count: 0 }
  let count = 0
  const value = Object.fromEntries(
    Object.entries(voyages).map(([uid, voyage]) => {
      if (!isNode(voyage)) return [uid, voyage]
      const course = placedOn(voyage.course, layerOf, (c) => ({ destinationLayer: layerOf(text(c.destinationMap)) }))
      count += course.count
      return [uid, { ...voyage, course: course.value }]
    })
  )
  return { value, count }
}

/** The party's one way back out of the Place it was in, given to each of them who was in there. */
function ownWaysBack(save: Node): Converted {
  const { placeVisit: visit, ...rest } = save
  if (!isNode(visit) || !text(visit.map)) return { value: save, count: 0 }
  const place = (v: Node) => text(v.place) || null
  const returns = Array.isArray(visit.returns) ? visit.returns.filter(isNode) : []
  const way = returns.map((step, i) => {
    const to = returns[i + 1] ?? visit
    return { map: step.map, layer: step.layer, at: step.at, place: place(step), to: { map: to.map, place: place(to) } }
  })
  const there = isNode(save.stand) ? save.stand[text(visit.map)] : null
  const party = Array.isArray(save.party) && save.party.length ? save.party.map(text) : Object.keys(isNode(save.characters) ? save.characters : {})
  const inside = party.filter((who) => isNode(there) && who in there)
  return { value: way.length && inside.length ? { ...rest, cameFrom: Object.fromEntries(inside.map((who) => [who, way])) } : rest, count: 1 }
}

/** A save from an earlier Seven, every position in it naming the map layer it is in and each person having their own way back; `written` names those whose play text it can't keep. */
export function layeredSave(save: Node, layerOf: LayerOfMap): { value: Node; count: number; written: string[] } {
  const stand = layeredStands(save.stand, layerOf)
  const parts: Record<string, Converted> = {
    stand,
    beings: layeredBeings(save.beings, layerOf),
    voyages: layeredVoyages(save.voyages, layerOf),
    placeVisit: placedOn(save.placeVisit, layerOf),
    battle: placedOn(save.battle, layerOf)
  }
  let count = 0
  const next: Node = { ...save }
  for (const [key, part] of Object.entries(parts)) {
    count += part.count
    if (part.count) next[key] = part.value
  }
  const spots = layeredSpots(next, layerOf)
  const ways = ownWaysBack(spots.value as Node)
  return { value: ways.value as Node, count: count + spots.count + ways.count, written: stand.written }
}
