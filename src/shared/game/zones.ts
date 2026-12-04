import { cleanComponents, createComponent, type ComponentDef } from './core'
import {
  ZoneAtmosphere,
  ZoneAura,
  ZoneEncounters,
  ZonePuzzle,
  ZoneSafety,
  ZoneTerrain
} from './components/zone'
import { PlaceMapPortal, PlaceScene } from './components/place'
import { CampSite, CommandTable, Container } from './components/object'
import { shapeBounds, smallestAt, type Point, type ShapeForm, type Size } from '../shapes'
import type { MapData, WorldMapUse } from '../maps'
import { classifyMapTerrain, sampleDomainSeedPoints, terrainDomainAt, type TerrainDomain } from './mapTerrain'

/**
 * Extracts and validates ECS ComponentDefs stored in a Region or Place record's `Comps` field.
 * Accepts either a JSON-encoded string (from WorldType `text` fields) or a raw array.
 */
export function zoneComponentsOf(record: Record<string, unknown> | null | undefined): ComponentDef[] {
  if (!record) return []
  const raw = record.Comps
  if (Array.isArray(raw)) return cleanComponents(raw)
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed: unknown = JSON.parse(raw)
      return cleanComponents(parsed)
    } catch {
      return []
    }
  }
  return []
}

/**
 * Serializes a clean list of Zone ComponentDefs into the canonical JSON string stored on a Region/Place `Comps` field.
 */
export function encodeZoneComponents(comps: ComponentDef[]): string {
  const cleaned = cleanComponents(comps)
  return cleaned.length ? JSON.stringify(cleaned) : ''
}

function formCenter(form: ShapeForm): Point {
  const b = shapeBounds(form)
  return { x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2) }
}

/**
 * Derives fallback Voronoi seeds for a map when explicit `regionSeeds` have not been painted yet:
 * 1. Explicit `use.regionSeeds`
 * 2. Centroids of `use.regionShapes`
 * 3. Average centroids of Places belonging to each Region on this map
 */
export function effectiveRegionSeeds(
  use: WorldMapUse,
  regions?: Record<string, Record<string, unknown>>,
  places?: Record<string, Record<string, unknown>>
): Record<string, Point> {
  const seeds: Record<string, Point> = {}
  for (const [key, pt] of Object.entries(use.regionSeeds ?? {})) {
    if (!regions || key in regions) seeds[key] = pt
  }
  if (Object.keys(seeds).length > 0) return seeds

  for (const [key, form] of Object.entries(use.regionShapes ?? {})) {
    if (!regions || key in regions) seeds[key] = formCenter(form)
  }
  if (places) {
    const accum: Record<string, { sx: number; sy: number; count: number }> = {}
    for (const [pKey, pRec] of Object.entries(places)) {
      const rKey = typeof pRec?.Region === 'string' ? pRec.Region.trim() : ''
      if (!rKey || rKey in seeds || (regions && !(rKey in regions))) continue
      const spawn = use.spawns?.[pKey]
      const form = use.shapes[pKey]
      const pt = spawn ?? (form ? formCenter(form) : null)
      if (!pt) continue
      const cur = accum[rKey] ?? { sx: 0, sy: 0, count: 0 }
      cur.sx += pt.x
      cur.sy += pt.y
      cur.count += 1
      accum[rKey] = cur
    }
    for (const [rKey, c] of Object.entries(accum)) {
      seeds[rKey] = { x: Math.round(c.sx / c.count), y: Math.round(c.sy / c.count) }
    }
  }
  return seeds
}

/**
 * Deterministically generates seamless Voronoi seeds for a set of Region keys.
 * Preserves existing shape/place centroids when known. When `map` has separate land and water terrain,
 * unplaced regions are seeded strictly inside tiles of `domain` (default `'land'`) via farthest-point
 * sampling so land regions NEVER drop into the ocean.
 */
export function autoSeedVoronoiRegions(
  regionKeys: string[],
  mapSize: Size,
  existingShapes?: Record<string, ShapeForm>,
  placeCentroidsByRegion?: Record<string, Point[]>,
  map?: MapData | null,
  domain: TerrainDomain = 'land'
): Record<string, Point> {
  const unique = [...new Set(regionKeys.filter(Boolean))]
  const w = Math.max(64, mapSize.w)
  const h = Math.max(64, mapSize.h)
  const out: Record<string, Point> = {}
  const unplaced: string[] = []

  for (const key of unique) {
    if (existingShapes?.[key]) {
      out[key] = formCenter(existingShapes[key])
      continue
    }
    const pts = placeCentroidsByRegion?.[key]
    if (pts && pts.length > 0) {
      const sx = pts.reduce((a, p) => a + p.x, 0) / pts.length
      const sy = pts.reduce((a, p) => a + p.y, 0) / pts.length
      out[key] = { x: Math.round(sx), y: Math.round(sy) }
      continue
    }
    unplaced.push(key)
  }

  if (unplaced.length > 0 && map) {
    const mask = classifyMapTerrain(map)
    if (mask && mask.landCount > 0 && mask.waterCount > 0) {
      const fixedInDomain = Object.values(out).filter((pt) => terrainDomainAt(mask, pt) === domain)
      const sampled = sampleDomainSeedPoints(mask, domain, unplaced.length, fixedInDomain)
      if (sampled.length === unplaced.length) {
        unplaced.forEach((key, idx) => {
          out[key] = sampled[idx]
        })
        return out
      }
    }
  }

  const total = unplaced.length
  const goldenAngle = Math.PI * (3 - Math.sqrt(5))
  const cx = w / 2
  const cy = h / 2
  const rx = w * 0.36
  const ry = h * 0.36

  unplaced.forEach((key, idx) => {
    if (total === 1 && Object.keys(out).length === 0) {
      out[key] = { x: Math.round(cx), y: Math.round(cy) }
      return
    }
    const radius = Math.sqrt((idx + 0.5) / Math.max(1, total))
    const angle = idx * goldenAngle
    out[key] = {
      x: Math.round(Math.max(16, Math.min(w - 16, cx + Math.cos(angle) * rx * radius))),
      y: Math.round(Math.max(16, Math.min(h - 16, cy + Math.sin(angle) * ry * radius)))
    }
  })

  return out
}

/**
 * Resolves which Region owns map coordinate `(point.x, point.y)`:
 * 1. Explicit `place.Region` when standing inside a Place assigned to a Region.
 * 2. Explicit hand-drawn `use.regionShapes` polygon override (`smallestAt`).
 * 3. Nearest Voronoi seed in `use.regionSeeds` (or derived centroids), strictly partitioned
 *    by terrain domain (Land vs. Water) when `map` is provided so land regions never cover ocean.
 * 4. If a world has exactly one Region and no seeds/shapes yet (and point is on land), that Region covers it.
 */
export function resolveRegionAt(
  point: Point,
  use: WorldMapUse,
  regions?: Record<string, Record<string, unknown>>,
  places?: Record<string, Record<string, unknown>>,
  placeKey?: string | null,
  map?: MapData | null
): string | null {
  if (placeKey && places?.[placeKey]) {
    const assigned = places[placeKey].Region
    if (typeof assigned === 'string' && assigned.trim() && (!regions || assigned in regions)) {
      return assigned.trim()
    }
  }

  const explicit = smallestAt(use.regionShapes ?? {}, point)
  if (explicit && (!regions || explicit in regions)) return explicit

  const mask = map ? classifyMapTerrain(map) : null
  const splitTerrain = Boolean(mask && mask.landCount > 0 && mask.waterCount > 0)
  const pointDomain: TerrainDomain = splitTerrain ? terrainDomainAt(mask, point) : 'land'

  const seeds = effectiveRegionSeeds(use, regions, places)
  let nearest: string | null = null
  let bestDistSq = Infinity
  for (const [key, seed] of Object.entries(seeds)) {
    if (splitTerrain && terrainDomainAt(mask, seed) !== pointDomain) continue
    const dx = point.x - seed.x
    const dy = point.y - seed.y
    const distSq = dx * dx + dy * dy
    if (distSq < bestDistSq) {
      bestDistSq = distSq
      nearest = key
    }
  }
  if (nearest) return nearest

  if (regions && pointDomain === 'land') {
    const keys = Object.keys(regions)
    if (keys.length === 1) return keys[0]
  }
  return null
}

/**
 * Computes the exact clipped Voronoi polygon for `seedKey` inside `[0, bounds.w] × [0, bounds.h]`
 * using Sutherland-Hodgman half-plane clipping against every other seed's perpendicular bisector.
 */
export function voronoiCellPolygon(seedKey: string, seeds: Record<string, Point>, bounds: Size): Point[] {
  const site = seeds[seedKey]
  if (!site) return []
  let poly: Point[] = [
    { x: 0, y: 0 },
    { x: bounds.w, y: 0 },
    { x: bounds.w, y: bounds.h },
    { x: 0, y: bounds.h }
  ]

  for (const [otherKey, other] of Object.entries(seeds)) {
    if (otherKey === seedKey) continue
    const nx = other.x - site.x
    const ny = other.y - site.y
    if (nx === 0 && ny === 0) continue
    const mx = (site.x + other.x) / 2
    const my = (site.y + other.y) / 2
    // Point p is inside the site's half-plane iff (p - m) · (other - site) <= 0
    const evalSide = (p: Point) => (p.x - mx) * nx + (p.y - my) * ny

    const next: Point[] = []
    for (let i = 0; i < poly.length; i++) {
      const curr = poly[i]
      const prev = poly[(i + poly.length - 1) % poly.length]
      const currVal = evalSide(curr)
      const prevVal = evalSide(prev)
      const currIn = currVal <= 0
      const prevIn = prevVal <= 0
      if (currIn !== prevIn) {
        const denom = prevVal - currVal
        if (Math.abs(denom) > 1e-6) {
          const t = prevVal / denom
          next.push({
            x: prev.x + (curr.x - prev.x) * t,
            y: prev.y + (curr.y - prev.y) * t
          })
        }
      }
      if (currIn) next.push(curr)
    }
    poly = next
    if (poly.length < 3) return []
  }

  return poly
}

export interface ResolvedZoneStack {
  regionKey: string | null
  regionName: string | null
  regionSummary: string | null
  region: Record<string, unknown> | null
  placeKey: string | null
  placeName: string | null
  place: Record<string, unknown> | null
  effectiveComps: ComponentDef[]
  safety: ZoneSafety | null
  encounters: ZoneEncounters | null
  terrain: ZoneTerrain | null
  auras: ZoneAura[]
  atmosphere: ZoneAtmosphere | null
  puzzle: ZonePuzzle | null
  isIndoors: boolean
}

const SINGLETON_ZONE_TYPES = new Set([
  ZoneSafety.type,
  ZoneEncounters.type,
  ZoneTerrain.type,
  ZoneAtmosphere.type,
  ZonePuzzle.type
])

function instantiate<T>(defs: ComponentDef[], type: string): T[] {
  const out: T[] = []
  for (const def of defs) {
    if (def.type !== type) continue
    const inst = createComponent(def)
    if (inst) out.push(inst as unknown as T)
  }
  return out
}

/**
 * Resolves the active Region + Place zone stack for a map coordinate.
 * Place components override Region singleton components of the same type
 * (so a warm safe Inn inside a cursed Swamp overrides `zone.safety`, `zone.atmosphere`,
 * and `zone.terrain`, and shelters occupants from `onlyOutdoors` Region auras).
 */
export function resolveZoneStack(opts: {
  point: Point | null
  use: WorldMapUse | null
  regions: Record<string, Record<string, unknown>>
  places: Record<string, Record<string, unknown>>
  placeKey?: string | null
  map?: MapData | null
}): ResolvedZoneStack {
  const { point, use, regions, places, map } = opts
  const placeKey =
    opts.placeKey !== undefined
      ? opts.placeKey
      : point && use
        ? smallestAt(use.shapes, point)
        : null
  const place = placeKey && places[placeKey] ? places[placeKey] : null
  const regionKey =
    point && use
      ? resolveRegionAt(point, use, regions, places, placeKey, map)
      : place && typeof place.Region === 'string' && regions[place.Region]
        ? place.Region
        : null
  const region = regionKey && regions[regionKey] ? regions[regionKey] : null

  const regionComps = zoneComponentsOf(region)
  const placeComps = zoneComponentsOf(place)
  const placeSingletonTypes = new Set(placeComps.map((c) => c.type).filter((t) => SINGLETON_ZONE_TYPES.has(t)))

  const mergedDefs: ComponentDef[] = [
    ...regionComps.filter((c) => !placeSingletonTypes.has(c.type)),
    ...placeComps
  ]

  const safety = instantiate<ZoneSafety>(mergedDefs, ZoneSafety.type).at(-1) ?? null
  const encounters = instantiate<ZoneEncounters>(mergedDefs, ZoneEncounters.type).at(-1) ?? null
  const terrain = instantiate<ZoneTerrain>(mergedDefs, ZoneTerrain.type).at(-1) ?? null
  const atmosphere = instantiate<ZoneAtmosphere>(mergedDefs, ZoneAtmosphere.type).at(-1) ?? null
  const puzzle = instantiate<ZonePuzzle>(mergedDefs, ZonePuzzle.type).at(-1) ?? null
  const isIndoors = Boolean(safety?.indoors)

  const regionAuras = instantiate<ZoneAura>(regionComps, ZoneAura.type).filter((a) => !(isIndoors && a.onlyOutdoors))
  const placeAuras = instantiate<ZoneAura>(placeComps, ZoneAura.type)
  const auras = [...regionAuras, ...placeAuras]

  const regionName = regionKey ? String(region?.Name || regionKey) : null
  const regionSummary = typeof region?.Summary === 'string' && region.Summary.trim() ? region.Summary.trim() : null
  const placeName = placeKey ? String(place?.Name || placeKey) : null

  return {
    regionKey,
    regionName,
    regionSummary,
    region,
    placeKey,
    placeName,
    place,
    effectiveComps: mergedDefs,
    safety,
    encounters,
    terrain,
    auras,
    atmosphere,
    puzzle,
    isIndoors
  }
}

/**
 * Formats a concise, structured summary of active Zone ECS rules for the Play DM
 * (used in `[SCENE UPDATE]` and region/place markdown cards).
 */
export function summarizeZoneConditions(stack: ResolvedZoneStack): string[] {
  const notes: string[] = []
  if (stack.safety) {
    if (stack.safety.safeForRest) {
      notes.push(stack.safety.indoors ? 'Safe indoor haven (rests are safe)' : 'Safe haven (rests are safe)')
    } else if (stack.safety.indoors) {
      notes.push('Indoors / sheltered')
    }
  }
  if (stack.terrain && (stack.terrain.speedMultiplier !== 1 || stack.terrain.difficultTerrain || stack.terrain.travelCostNote)) {
    const parts: string[] = []
    if (stack.terrain.difficultTerrain) parts.push('difficult terrain')
    if (stack.terrain.speedMultiplier !== 1) parts.push(`${Math.round(stack.terrain.speedMultiplier * 100)}% movement speed`)
    if (stack.terrain.requiredTag) parts.push(`requires ${stack.terrain.requiredTag}`)
    if (stack.terrain.travelCostNote) parts.push(stack.terrain.travelCostNote)
    notes.push(`Terrain: ${parts.join(', ')}`)
  }
  for (const aura of stack.auras) {
    if (aura.mode === 'apply' && aura.buffId) {
      notes.push(`Zone aura: applies ${aura.buffId} every ${aura.intervalMinutes} min${aura.flavorText ? ` (${aura.flavorText})` : ''}`)
    } else if (aura.mode === 'cleanse') {
      const target = aura.cleanseTags.length ? aura.cleanseTags.join(', ') : (aura.buffId || 'afflictions')
      notes.push(`Zone aura: cleanses ${target} over ${aura.intervalMinutes} min`)
    }
  }
  if (stack.encounters && (stack.encounters.chancePerHour > 0 || stack.encounters.chanceOnCamp > 0)) {
    const bits: string[] = []
    if (stack.encounters.chancePerHour > 0) bits.push(`${stack.encounters.chancePerHour}%/hr wandering encounters`)
    if (stack.encounters.chanceOnCamp > 0 && !stack.safety?.safeForRest) bits.push(`${stack.encounters.chanceOnCamp}% camp ambush risk`)
    if (bits.length) notes.push(`Danger: ${bits.join(', ')}`)
  }
  if (stack.atmosphere && (stack.atmosphere.weather || stack.atmosphere.lightingNote || stack.atmosphere.moodPreset !== 'none')) {
    const bits: string[] = []
    if (stack.atmosphere.weather) bits.push(`weather: ${stack.atmosphere.weather}`)
    if (stack.atmosphere.moodPreset !== 'none') bits.push(`mood: ${stack.atmosphere.moodPreset}`)
    if (stack.atmosphere.lightingNote) bits.push(stack.atmosphere.lightingNote)
    notes.push(`Atmosphere: ${bits.join(' · ')}`)
  }
  if (stack.puzzle && (stack.puzzle.title || stack.puzzle.prompt)) {
    notes.push(`Area trial: ${stack.puzzle.title || stack.puzzle.puzzleId}${stack.puzzle.solvedFlag ? ` (flag: ${stack.puzzle.solvedFlag})` : ''}`)
  }
  return notes
}

export interface PlacePassageOption {
  kind: 'child' | 'parent' | 'exit'
  label: string
  targetKey: string
  targetName: string
  isMapPortal: boolean
  targetMapId: string | null
  travelMinutes: number
  locked: boolean
  lockedMessage: string | null
}

export interface ResolvedPlaceNav {
  scene: PlaceScene | null
  portal: PlaceMapPortal | null
  campSite: CampSite | null
  container: Container | null
  commandTable: CommandTable | null
  parentKey: string | null
  parentName: string | null
  passages: PlacePassageOption[]
}

/**
 * Resolves a Place's pure ECS entry components (`place.scene`, `place.map_portal`,
 * `camp_site`, `container`, `command_table`) and builds the diegetic room/passageway navigation list
 * from `Inside`, child places (`Places_inside`), and `Exits` with selective `travelMinutes`.
 */
export function resolvePlaceNav(
  placeKey: string,
  places: Record<string, Record<string, unknown>>,
  flags: Record<string, string | number | boolean> = {}
): ResolvedPlaceNav {
  const rec = places[placeKey]
  const comps = zoneComponentsOf(rec)
  const scene = instantiate<PlaceScene>(comps, PlaceScene.type).at(-1) ?? null
  const portal = instantiate<PlaceMapPortal>(comps, PlaceMapPortal.type).at(-1) ?? null
  const campSite = instantiate<CampSite>(comps, CampSite.type).at(-1) ?? null
  const container = instantiate<Container>(comps, Container.type).at(-1) ?? null
  const commandTable = instantiate<CommandTable>(comps, CommandTable.type).at(-1) ?? null

  const parentRaw = typeof rec?.Inside === 'string' ? rec.Inside.trim() : ''
  const parentKey = parentRaw && parentRaw !== placeKey && parentRaw in places ? parentRaw : null
  const parentName = parentKey ? String(places[parentKey]?.Name || parentKey) : null

  const makePassage = (kind: 'child' | 'parent' | 'exit', targetKey: string, labelOverride?: string): PlacePassageOption => {
    const targetRec = places[targetKey]
    const targetComps = zoneComponentsOf(targetRec)
    const targetPortal = instantiate<PlaceMapPortal>(targetComps, PlaceMapPortal.type).at(-1) ?? null
    const targetScene = instantiate<PlaceScene>(targetComps, PlaceScene.type).at(-1) ?? null
    const targetName = String(targetRec?.Name || targetKey)
    const travelMinutes = targetPortal?.travelMinutes ?? targetScene?.travelMinutes ?? 0
    const locked = Boolean(targetPortal?.requiredFlag && !flags[targetPortal.requiredFlag])
    return {
      kind,
      label: labelOverride?.trim() || targetName,
      targetKey,
      targetName,
      isMapPortal: Boolean(targetPortal?.targetMapId),
      targetMapId: targetPortal?.targetMapId || null,
      travelMinutes,
      locked,
      lockedMessage: locked ? (targetPortal?.lockedMessage ?? 'Sealed') : null
    }
  }

  const passages: PlacePassageOption[] = []
  const seenTargets = new Set<string>()

  // 1. Direct child rooms inside this Place (e.g. Tavern -> Upstairs Landing, Guest Room, Cellar)
  const children = Object.keys(places)
    .filter((k) => k !== placeKey && places[k]?.Inside === placeKey)
    .sort((a, b) => String(places[a]?.Name || a).localeCompare(String(places[b]?.Name || b)))
  for (const childKey of children) {
    passages.push(makePassage('child', childKey))
    seenTargets.add(childKey)
  }

  // 2. Explicit immediate Exits linked on this Place
  const rawExits = Array.isArray(rec?.Exits) ? rec.Exits : []
  for (const raw of rawExits) {
    if (!raw || typeof raw !== 'object') continue
    const e = raw as { text?: unknown; ref?: unknown }
    const ref = typeof e.ref === 'string' ? e.ref.trim() : ''
    if (!ref || !(ref in places) || ref === placeKey || seenTargets.has(ref)) continue
    const label = typeof e.text === 'string' && e.text.trim() ? e.text.trim() : String(places[ref]?.Name || ref)
    passages.push(makePassage('exit', ref, label))
    seenTargets.add(ref)
  }

  // 3. Parent Place return passage (if not already linked via Exits)
  if (parentKey && !seenTargets.has(parentKey)) {
    passages.push(makePassage('parent', parentKey, `Back to ${parentName}`))
  }

  return {
    scene,
    portal,
    campSite,
    container,
    commandTable,
    parentKey,
    parentName,
    passages
  }
}
