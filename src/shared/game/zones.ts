import { errorReport } from '../problems'
import { cleanComponents, createComponent, type ComponentDef } from './core'
import { isZoneRule, type ZoneRule } from './interfaces/ZoneRule'
import {
  ZoneAtmosphere,
  ZoneAura,
  ZoneEncounters,
  ZonePuzzle,
  ZoneSafety,
  ZoneTerrain
} from './components/zone'
import { PlaceMapPortal, PlaceScene } from './components/place'
import { PassagePiece } from './components/world/Passage'
import { CampSite, CommandTable, Container } from './components/object'
import { placePath, findLayer, entranceSpot, wholeMap, type MapLook, type MapSpot, type WorldMapUse } from '../maps'
import { exteriorPlace, parentOf } from './geography'
import { MapCells } from './cells/MapCells'

/**
 * Extracts and validates ECS ComponentDefs stored in a Region or Place record's `Comps` field.
 * Accepts either a JSON-encoded string (from WorldType `text` fields) or a raw array. Throws, naming the record, when
 * its `Comps` text is not valid JSON (`encodeZoneComponents` always writes valid JSON, so the record was changed outside
 * Seven), rather than its rules silently stopping.
 */
export function zoneComponentsOf(record: Record<string, unknown> | null | undefined): ComponentDef[] {
  if (!record) return []
  const raw = record.Comps
  if (Array.isArray(raw)) return cleanComponents(raw)
  if (typeof raw !== 'string' || !raw.trim()) return []
  try {
    return cleanComponents(JSON.parse(raw))
  } catch (err) {
    const name = typeof record.Name === 'string' && record.Name ? record.Name : 'A region or place'
    throw new Error(`${name} has pieces that can't be read: ${errorReport(err).message}`)
  }
}

/**
 * Serializes a clean list of Zone ComponentDefs into the canonical JSON string stored on a Region/Place `Comps` field.
 */
export function encodeZoneComponents(comps: ComponentDef[]): string {
  const cleaned = cleanComponents(comps)
  return cleaned.length ? JSON.stringify(cleaned) : ''
}

export interface ExteriorMap {
  use: WorldMapUse
  map: MapLook
}

/** Only the painted cell under the outermost entrance can supply a Place's Region. */
export function resolveRegionAt(
  spot: MapSpot | null,
  use: WorldMapUse,
  regions?: Record<string, Record<string, unknown>>,
  places?: Record<string, Record<string, unknown>>,
  placeKey?: string | null,
  look?: MapLook | null
): string | null {
  const map = look?.outline
  if (!look || !map || map.id !== use.map) return null
  if (placeKey) {
    if (!places?.[placeKey]) return null
    const entry = use.entrances?.[exteriorPlace(places, placeKey)]
    if (!entry || !findLayer(map.layers, entry.object)) return null
    spot = entranceSpot(map, entry)
  }
  if (!spot) return null
  const owner = MapCells.of(look.around(spot)).dataAt(use.cellRegions, spot.at)
  return owner && (!regions || Object.hasOwn(regions, owner)) ? owner : null
}


/** Resolve each exterior once. A filtered parent leaves the visible subtree unassigned. `look` gives how each map is looked at (whole, by default). */
export function placeRegions(places: Record<string, Record<string, unknown>>, uses: WorldMapUse[], look: (use: WorldMapUse) => MapLook = (use) => wholeMap(use.instance)) {
  const sources = new Map<string, WorldMapUse>()
  for (const use of uses) for (const key of Object.keys(use.entrances ?? {})) sources.set(key, use)
  const owners = new Map<string, string | null>()
  return Object.fromEntries(Object.keys(places).map(key => {
    const root = placePath(places, key)[0]
    if (!root || parentOf(places, root)) return [key, null]
    if (!owners.has(root)) {
      const use = sources.get(root)
      owners.set(root, use ? resolveRegionAt(null, use, undefined, places, root, look(use)) : null)
    }
    return [key, owners.get(root) ?? null]
  })) as Record<string, string | null>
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
  spot: MapSpot | null
  use: WorldMapUse | null
  regions: Record<string, Record<string, unknown>>
  places: Record<string, Record<string, unknown>>
  placeKey?: string | null
  map?: MapLook | null
  exterior?: (root: string) => ExteriorMap | null
}): ResolvedZoneStack {
  const { spot, use, regions, places, map } = opts
  const placeKey = opts.placeKey ?? null
  const place = placeKey ? places[placeKey] : null
  const outside = place && placeKey && opts.exterior ? opts.exterior(exteriorPlace(places, placeKey)) : null
  const source = outside?.use ?? use
  const regionKey = source && (spot || placeKey)
    ? resolveRegionAt(spot, source, regions, places, placeKey, outside?.map ?? map)
    : null
  const region = regionKey && regions[regionKey] ? regions[regionKey] : null

  const regionComps = zoneComponentsOf(region)
  const placeComps = zoneComponentsOf(place)
  const overridesRegion = (def: ComponentDef): boolean => {
    const rule = createComponent(def)
    return isZoneRule(rule) && rule.overridesRegion()
  }
  const placeSingletonTypes = new Set(placeComps.filter(overridesRegion).map((c) => c.type))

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
  const rules: ZoneRule<ResolvedZoneStack>[] = [stack.safety, stack.terrain, ...stack.auras, stack.encounters, stack.atmosphere, stack.puzzle].filter((r) => r !== null)
  return rules.flatMap((rule) => rule.zoneNotes(stack))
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
  portal: PlaceMapPortal | PassagePiece | null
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
  const legacyPortal = instantiate<PlaceMapPortal>(comps, PlaceMapPortal.type).at(-1) ?? null
  const passage = instantiate<PassagePiece>(comps, PassagePiece.type).at(-1) ?? null
  const portal: PlaceMapPortal | PassagePiece | null = (passage && passage.mode === 'map' && passage.targetMapId ? passage : null) ?? legacyPortal
  const campSite = instantiate<CampSite>(comps, CampSite.type).at(-1) ?? null
  const container = instantiate<Container>(comps, Container.type).at(-1) ?? null
  const commandTable = instantiate<CommandTable>(comps, CommandTable.type).at(-1) ?? null

  const parentRaw = typeof rec?.Inside === 'string' ? rec.Inside.trim() : ''
  const parentKey = parentRaw && parentRaw !== placeKey && parentRaw in places ? parentRaw : null
  const parentName = parentKey ? String(places[parentKey]?.Name || parentKey) : null

  const makePassage = (kind: 'child' | 'parent' | 'exit', targetKey: string, labelOverride?: string): PlacePassageOption => {
    const targetRec = places[targetKey]
    const targetComps = zoneComponentsOf(targetRec)
    const targetLegacyPortal = instantiate<PlaceMapPortal>(targetComps, PlaceMapPortal.type).at(-1) ?? null
    const targetPassage = instantiate<PassagePiece>(targetComps, PassagePiece.type).at(-1) ?? null
    const targetPortal: PlaceMapPortal | PassagePiece | null =
      (targetPassage && targetPassage.mode === 'map' && targetPassage.targetMapId ? targetPassage : null) ?? targetLegacyPortal
    const targetScene = instantiate<PlaceScene>(targetComps, PlaceScene.type).at(-1) ?? null
    const targetName = String(targetRec?.Name || targetKey)
    const travelMinutes = (targetPortal ?? targetScene)?.travelTime() ?? 0
    const sealed = targetPortal?.sealedFor(flags) ?? null
    const locked = sealed !== null
    return {
      kind,
      label: labelOverride?.trim() || targetName,
      targetKey,
      targetName,
      isMapPortal: Boolean(targetPortal?.targetMapId),
      targetMapId: targetPortal?.targetMapId || null,
      travelMinutes,
      locked,
      lockedMessage: sealed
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
