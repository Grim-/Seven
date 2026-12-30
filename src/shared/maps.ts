import { parentOf, readGeography, type MapSubdivision, type PlaceEntrance } from './game/geography'
import { boundsCenter, type Bounds, type Point, type ShapeForm, type Size } from './shapes'
import { PLACE_TYPE_KEY, WORLD_LINK_KIND, recordKey, worldPart } from './world'
import type { DndStats } from './dnd'
import type { EntityRecord } from './game/core/GameEntity'
import { cleanTrigger, type TriggerDef } from './game/triggers'
import { cleanStoryboardBinding } from './game/storyboards'
import { cleanInteractionPoints } from './game/core/params'
import { componentClass, type ComponentDef } from './game/core/registry'
import { isAnimate } from './game/interfaces/Animate'
import type { ConditionDef } from './game/core/conditions'
import { wireActKind, type WireAct } from './game/wireActs'
import { refsIn } from './story'
import { cleanMapGraph, type MapGraph } from './mapGraphs'
import type { StoredMap } from './mapGen/storedMap'
import { cleanTagList } from './tags'
import { findMapLayerType, mapLayerType, type TileArea } from './mapLayers'
import { areaBounds } from './mapLayers/area'
import { mapLayerHolding, mapSpace, withEachSpace } from './mapLayers/completeMap'

export interface LayerBase {
  id: string
  name: string
  visible: boolean
  opacity: number
  offset: Point
  zoom: ZoomRange
}

export interface ZoomRange {
  min: number | null
  max: number | null
}

export const ANY_ZOOM: ZoomRange = { min: null, max: null }

export function showsAt(layer: LayerBase, scale: number): boolean {
  return (layer.zoom.min === null || scale >= layer.zoom.min) && (layer.zoom.max === null || scale <= layer.zoom.max)
}

export function zoomLabel(z: ZoomRange): string | null {
  const x = (n: number) => `${Math.round(n * 100) / 100}×`
  if (z.min !== null && z.max !== null) return `${x(z.min)}–${x(z.max)}`
  if (z.min !== null) return `≥ ${x(z.min)}`
  if (z.max !== null) return `≤ ${x(z.max)}`
  return null
}

/** A registered collision type id; '' leaves the ground under it alone. */
export type CollisionTypeId = string

/** Normalized (0..1) collision footprint relative to a sprite's width & height. */
export interface CollisionBox {
  x: number
  y: number
  w: number
  h: number
}

export type ObjectStateMatch = 'is_set' | 'is_not_set' | 'equals'

export interface ObjectStateRule {
  id: string
  name?: string
  priority?: number
  flag: string
  match?: ObjectStateMatch
  value?: string | number | boolean
  image?: string
  collision?: CollisionTypeId
  opacity?: number
  visible?: boolean
}

export interface ResolvedObjectState {
  image: string
  collision: CollisionTypeId
  opacity: number
  visible: boolean
  activeRuleId: string | null
}

/** How an object looks in one state (null: its own look). */
export function objectLook(object: Pick<ObjectLayerData, 'image' | 'collision' | 'opacity' | 'visible'>, rule: ObjectStateRule | null): ResolvedObjectState {
  const opacity = typeof object.opacity === 'number' && object.opacity > 0 ? object.opacity : 1
  return {
    image: rule?.image || object.image,
    collision: rule?.collision ?? object.collision ?? '',
    opacity: typeof rule?.opacity === 'number' ? rule.opacity : opacity,
    visible: rule?.visible !== undefined ? rule.visible : object.visible !== false,
    activeRuleId: rule?.id ?? null
  }
}

export function resolveObjectState(
  object: ObjectLayerData,
  flags: Record<string, string | number | boolean> = {}
): ResolvedObjectState {
  const rules = object.states ?? []
  const sorted = [...rules].sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))
  const matches = (rule: ObjectStateRule) => {
    const val = flags[rule.flag]
    if (rule.match === 'is_not_set') return val === undefined || val === false || val === '' || val === 0
    if (rule.match === 'equals') return String(val) === String(rule.value)
    return Boolean(val)
  }
  return objectLook(object, sorted.find(matches) ?? null)
}

export function newObject(name: string, image: string, imageSize: Size, at: Point): ObjectLayerData {
  return { id: crypto.randomUUID(), kind: 'object', name, visible: true, opacity: 1, offset: at, zoom: ANY_ZOOM, image, size: imageSize, scale: 1, rotation: 0, collision: 'when_allowed', states: [] }
}

/** The tileset a tile id (its gid without flip bits) belongs to: the one starting nearest below it. */
export function tilesetOfTile(sets: readonly Tileset[], id: number): Tileset | undefined {
  let found: Tileset | undefined
  for (const t of sets) if (t.first <= id && (!found || t.first > found.first)) found = t
  return found
}

export function mapObjects(layers: MapLayer[]): ObjectLayerData[] {
  return layers.flatMap((l) => (l.kind === 'object' ? [l] : mapObjects(childLayers(l) ?? [])))
}

/**
 * A map to look things up on at a point: its outline (layers, objects, size, without chunked parts it may not hold) and
 * the map with what lies under a point (its chunk's cells and collision) read in.
 */
export interface MapLook {
  readonly outline: MapData
  /** The space the spot is in, with what lies under it read in. */
  around(spot: MapSpot): MapSpace
}

/** A map held whole, looked at anywhere. */
export function wholeMap(map: MapData): MapLook {
  return { outline: map, around: (spot) => mapSpace(map, spot.layer) }
}

/** Where an entrance object stands: its map layer and its centre there. */
export function entranceSpot(map: MapData, entry: PlaceEntrance): MapSpot {
  const object = mapObjects(map.layers).find(o => o.id === entry.object)
  if (!object) throw new Error('Missing entrance object ' + entry.object + ' on ' + map.id)
  return objectSpot(map, object)
}

/** Where a map object stands: the map layer it is in and its centre there. */
export function objectSpot(map: MapData, object: ObjectLayerData): MapSpot {
  const space = mapLayerHolding(map.layers, object.id)
  if (!space) throw new Error(object.name + ' is not in a map layer of ' + map.name + '.')
  return { layer: space.id, at: objectCenter(object, map.layers) }
}

export function objectCenter(object: ObjectLayerData, layers: MapLayer[] = []): Point {
  const center = {
    x: object.offset.x + object.size.w * object.scale / 2,
    y: object.offset.y + object.size.h * object.scale / 2
  }
  function locate(list: MapLayer[], x: number, y: number): Point | undefined {
    for (const layer of list) {
      if (layer.id === object.id) return { x: center.x + x, y: center.y + y }
      const children = childLayers(layer)
      if (!children) continue
      // A map layer is a space of its own: what is in it is placed from its 0,0.
      const own = Boolean(mapLayerType(layer).collision)
      const found = locate(children, own ? 0 : x + layer.offset.x, own ? 0 : y + layer.offset.y)
      if (found) return found
    }
    return undefined
  }
  return locate(layers, 0, 0) ?? center
}

/** The tiles a space has: its map layer's area, whose first column and row may be below 0. */
export function spaceArea(map: MapSpace): TileArea {
  const own = map.layers.find((l) => l.id === map.space)
  const area = own && mapLayerType(own).collision?.(own).area
  if (!area) throw new Error(`${map.name}'s space "${map.space}" lost its map layer.`)
  return area
}

/** Where a space lies in its own pixels: its corner (left of or above 0,0 when it has grown that way) and how big it is. */
export const mapBounds = (map: MapSpace): Bounds => areaBounds(spaceArea(map), map.tile)

export function newGroup(name: string, layers: MapLayer[] = []): GroupLayerData {
  return { id: crypto.randomUUID(), kind: 'group', name, visible: true, opacity: 1, offset: { x: 0, y: 0 }, zoom: ANY_ZOOM, layers }
}

/** A tile layer's tiles by chunk key (`"<chunk column>,<chunk row>"`, below 0 left of and above tile 0,0): each a whole chunk of gids, row by row. Never changed in place: a change makes a new chunk (`TileWriter`). */
export type TileChunks = Readonly<Record<string, readonly number[]>>

export interface TileLayerData extends LayerBase {
  kind: 'tiles'
  /** Its tiles, a chunk at a time; a chunk with no tiles is not kept. Read them with `tileAt` and write them with `TileWriter`. */
  chunks: TileChunks
}

export interface PictureLayer {
  image: string
  size: Size
  scale: number
  rotation: number
  /** Mirrored left to right (before turning). */
  flip?: boolean
  /**
   * Camera-relative zoom scaling (-1..1, default 0):
   * 0 = fixed world size; >0 keeps landmarks/towns visible when zoomed out (1 = constant screen size);
   * <0 shrinks faster when zoomed out so local props/airships don't loom from space.
   */
  zoomScale?: number
}

export interface ImageLayerData extends LayerBase, PictureLayer {
  kind: 'image'
}

export interface GroupLayerData extends LayerBase {
  kind: 'group'
  layers: MapLayer[]
}

export interface ObjectLayerData extends LayerBase, PictureLayer {
  interactionPoints?: ComponentDef[]
  kind: 'object'
  collision?: CollisionTypeId
  /** Normalized (0..1) collision footprint; defaults to full sprite frame when omitted. */
  collisionBox?: CollisionBox
  states?: ObjectStateRule[]
  /** The faction that owns it. */
  owner?: string
  /** In-world description (inscription, lore, appearance) shown when inspecting or talking to it. */
  description?: string
  comps?: ComponentDef[]
  /** Optional per-placement crew character template overrides (indexed by VesselCrew roles). */
  crew?: string[]
  /** The prop it was placed from (`library:<id>` or `built-in:<id>`), so a brush can tell its props apart. */
  template?: string
}

/** True when a placed map object spawns as an independent being in play: one of its pieces makes it act on its own (see `Animate`). */
export function isBeingMapObject(obj: Pick<ObjectLayerData, 'comps'>): boolean {
  return (obj.comps ?? []).some((c) => isAnimate(componentClass(c.type)?.prototype))
}

/** A named spot a map's generator marked (Map Output's Landmarks), at a tile of the map layer it belongs to. */
export interface MapLandmark {
  id: string
  name: string
  column: number
  row: number
}

/** What is placed in one space (a map layer), in its own pixels. */
/** The sorts of thing a space keeps as lists, each thing with an id of its own. */
export interface SpaceLists {
  triggers: TriggerDef
  spawners: CreatureSpawner
  /** Named player spawn / respawn points (made by the generator or placed by hand). */
  spawnPoints: MapSpawnPoint
  /** Signal wires connecting props and triggers in this space. */
  links: Wire
}

/** Each list a space keeps. */
export type SpaceListed = { [K in keyof SpaceLists]?: SpaceLists[K][] }

export type SpaceThings = SpaceListed & {
  shapes?: Record<string, ShapeForm>
  /** Shown in place of its tiles when it is seen from afar. */
  farPicture?: FarPicture
}

/** A picture of a space seen from afar: its asset id, and what it shows (the space's pixels when it was set), so it stays put when the space grows. */
export interface FarPicture {
  image: string
  box: Bounds
}

/** A map layer: a space of its own (its 0,0, area, layers, collision, cells and everything placed in it), added and removed as one. */
export interface MapLayerData extends LayerBase, SpaceThings {
  kind: 'map'
  /** The tiles it has. Tile 0,0 never moves: growing left or up makes `column` or `row` smaller and renumbers nothing. */
  area: TileArea
  layers: MapLayer[]
  collision: CollisionPaint
  /** Its cells, in its own pixels from its 0,0, made from its own tiles (not those of complete maps inside it). */
  cells?: MapSubdivision
  /** Its generator's landmarks; regenerating the map replaces them, removing it removes them. */
  landmarks?: MapLandmark[]
  /**
   * What its generator made, kept exactly (every value behind its tiles), its top-left on this map's tile 0,0;
   * painting its ground keeps it in step. What a graph that changes a map is given, and what Get Map reads.
   */
  made?: StoredMap
}

/** Collision painted over the tiles, stored only where painted, in square chunks of `COLLISION_CHUNK` tiles. */
export interface CollisionPaint {
  /** The collision types used here; '' is painted clear (no collision whatever the tile says). */
  types: string[]
  /** Chunks by `"<chunk column>,<chunk row>"`: per tile, 0 when unpainted (the tile decides), else 1 + its index in `types`. */
  chunks: Record<string, number[]>
}

export { COLLISION_CHUNK } from './mapLayers/chunk'

export type MapLayer = TileLayerData | ImageLayerData | GroupLayerData | ObjectLayerData | MapLayerData

export interface Tileset {
  id: string
  name: string
  image: string
  first: number
  tile: Size
  columns: number
  count: number
  margin: number
  spacing: number
  /** Optional explicit resolver id (e.g. 'wang-4corner' | 'plain-grid'). */
  resolver?: string
  /** Optional Wang `.tsx` mapping asset ID. */
  wangAssetId?: string
  /** Optional UV bleed inset in pixels (inherited from AssetMeta.atlas when attached). */
  bleedInset?: number
  /** Each tile's collision type (a registered collision type id), by its index in the tileset; tiles not listed have none. */
  collision?: Record<number, string>
}

export type CreatureDisposition = 'hostile' | 'neutral' | 'friendly'
export type SpawnerTriggerMode = 'map_load' | 'proximity' | 'on_flag' | 'action_only'
export type SpawnerResetMode = 'never' | 'on_rest' | 'on_flag' | 'action_only' | 'on_map_enter'

export interface CreatureSpawner {
  interactionPoints?: ComponentDef[]
  id: string
  name: string
  monsterId: string
  at: Point
  scale?: number
  facing?: number
  faction?: string
  disposition: CreatureDisposition
  spawnWhen: SpawnerTriggerMode
  triggerRadius?: number
  spawnFlag?: string
  resetWhen: SpawnerResetMode
  resetFlag?: string
  lootTableId?: string
}

export interface MapSpawnPoint {
  id: string
  label: string
  at: Point
  /** When true, used as the default starting / respawn point on this map. */
  isDefault?: boolean
}

/** A map: its map layers (each a space of its own) at its top level, groups of them allowed. */
export interface MapData {
  id: string
  name: string
  tags?: string[]
  tile: Size
  tilesets: Tileset[]
  layers: MapLayer[]
  /** The map graph (with its seed and size) this Blueprint was last generated from: rerun to get its Map back. */
  generator?: MapGraph
  updatedAt: number
}

/** One map layer of a map as a map of its own: what everything working in one space is handed (`mapSpace`). Its `layers` hold only that map layer (at 0,0, without what is placed in it, which is here). */
export interface MapSpace extends MapData, SpaceThings {
  /** The map layer it is; how big it is, is that layer's (`spaceArea`, `mapBounds`). */
  space: string
}

/** A spot on a map: the map layer (its space) and the point in it. */
export interface MapSpot {
  layer: string
  at: Point
}

/** A spot on one of a world's maps. */
export interface WorldSpot extends MapSpot {
  map: string
}

/** Where a character stands on a map. */
export type Standing = MapSpot

export interface ConditionGating {
  needsFlag?: string
  hiddenIfFlag?: string
}

export function checkConditionGating(
  gating: ConditionGating | undefined,
  flags: Record<string, string | number | boolean> = {}
): boolean {
  if (!gating) return true
  if (gating.needsFlag && !flags[gating.needsFlag]) return false
  if (gating.hiddenIfFlag && Boolean(flags[gating.hiddenIfFlag])) return false
  return true
}

export interface AtlasCreationRecord {
  type: 'region' | 'place'
  key: string
  name: string
  parent?: string | null
}

export interface WorldMapUse {
  instance: MapData
  templateHashes?: Record<string, string>
  cellRegions?: Record<string, string>
  entrances?: Record<string, PlaceEntrance>
  tokenInteractions?: Record<string, ComponentDef[]>
  /** The world's own map: its id in this world, the same as `instance.id`. */
  map: string
  /** The Map Studio map this one was made from. */
  template: string
  /** For each Map Studio map its objects lead to, the map of this world that stands for it. */
  leadsTo?: Record<string, string>
  stand: Record<string, Standing>
  layerGating?: Record<string, ConditionGating>
  propGating?: Record<string, ConditionGating>
  layers?: MapUseLayer[]
  layerOf?: Record<string, string>
}

export interface MapUseLayer {
  id: string
  name: string
  parent: string | null
  gating: ConditionGating
}

export interface Wire {
  id: string
  from: string
  to: string
  signal: string
  act: WireAct
  /** Checked on `to` before acting. */
  when?: ConditionDef[]
}

export const PROP_THING = 'prop'
export const TRIGGER_THING = 'trigger'
export const SPAWNER_THING = 'spawner'
export const TOKEN_THING = 'token'
export const PLACE_THING = 'place'
export const REGION_THING = 'region'

export const mapThingKey = (type: string, id: string): string => `${type}:${id}`

export function mapThingOf(key: string): { type: string; id: string } {
  const at = key.indexOf(':')
  return { type: key.slice(0, at), id: key.slice(at + 1) }
}

export function layerChainOn(layers: MapUseLayer[], id: string | null | undefined, flags: Flags): boolean {
  const seen = new Set<string>()
  for (let at = id; at && !seen.has(at); ) {
    seen.add(at)
    const layer = layers.find((l) => l.id === at)
    if (!layer) return true
    if (!checkConditionGating(layer.gating, flags)) return false
    at = layer.parent
  }
  return true
}

export function layerOn(use: Pick<WorldMapUse, 'layers' | 'layerOf'>, thing: string, flags: Flags): boolean {
  return layerChainOn(use.layers ?? [], use.layerOf?.[thing], flags)
}

export function mapUseInPlay(use: WorldMapUse, flags: Flags): WorldMapUse {
  if (!use.layers?.length) return use
  const on = (type: string) => (id: string) => layerOn(use, mapThingKey(type, id), flags)
  const keep = <T>(rec: Record<string, T> | undefined, type: string): Record<string, T> => Object.fromEntries(Object.entries(rec ?? {}).filter(([k]) => on(type)(k)))
  return {
    ...use,
    entrances: keep(use.entrances, PLACE_THING),
    cellRegions: Object.fromEntries(Object.entries(use.cellRegions ?? {}).filter(([, region]) => on(REGION_THING)(region))),
    stand: keep(use.stand, TOKEN_THING),
    instance: withEachSpace(use.instance, (layer) => (layer.triggers ? { ...layer, triggers: layer.triggers.filter((t) => on(TRIGGER_THING)(t.id)) } : layer))
  }
}

/** Removes any signal wires connected to `keys` from a space or map layer. */
export function withoutThingLinks<S extends Pick<SpaceListed, 'links'>>(space: S, keys: readonly string[]): S {
  if (!space.links?.length || !keys.length) return space
  const gone = new Set(keys)
  const kept = space.links.filter((l) => !gone.has(l.from) && !gone.has(l.to))
  return kept.length === space.links.length ? space : { ...space, links: kept }
}

export function forgetMapThing(use: WorldMapUse, key: string): WorldMapUse {
  const { [key]: _gone, ...layerOf } = use.layerOf ?? {}
  return {
    ...use,
    layerOf,
    instance: withEachSpace(use.instance, (layer) => withoutThingLinks(layer, [key]))
  }
}

export function layerDescendants(layers: MapUseLayer[], id: string): Set<string> {
  const out = new Set<string>([id])
  for (let grew = true; grew; ) {
    grew = false
    for (const l of layers) if (l.parent && out.has(l.parent) && !out.has(l.id)) {
      out.add(l.id)
      grew = true
    }
  }
  return out
}

export type JourneyKind = 'moved' | 'action' | 'decision'

export interface JourneyEntry {
  at: string
  kind: JourneyKind
  text: string
}

export interface PlaceVisitor {
  disposition?: CreatureDisposition
  sheet: string
  name: string
  image: string | null
  line: string
  dnd: (Pick<DndStats, 'hp' | 'ac' | 'stats' | 'conditions'> & { speed?: number; hitDice?: DndStats['hitDice'] }) | null
  game?: EntityRecord | null
  gameRules?: string
  faction?: string | null
  hidden?: boolean
  agent: string | null
}

export interface TokenVisitor extends PlaceVisitor {
  token: string
  source: string
  hp: { cur: number; max: number } | null
}

export function asToken(visitor: PlaceVisitor, token: string, source: string, hp?: { cur: number; max: number } | null): TokenVisitor {
  return {
    ...visitor,
    token,
    source,
    hp: hp !== undefined ? hp : (visitor.dnd ? { cur: visitor.dnd.hp.cur, max: visitor.dnd.hp.max } : null)
  }
}

export interface MapMeta {
  id: string
  name: string
  /** What it is (`dungeon`, `frost`, `arena`); set by hand or copied from the recipe it was made from. */
  tags?: string[]
  updatedAt: number
}

export const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
export const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback)
export const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
export const size = (v: unknown): Size => ({ w: Math.max(1, num(obj(v).w, 1)), h: Math.max(1, num(obj(v).h, 1)) })
export const point = (v: unknown): Point => ({ x: num(obj(v).x, 0), y: num(obj(v).y, 0) })

function cleanZoom(raw: unknown): ZoomRange {
  const v = obj(raw)
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : null)
  return { min: n(v.min), max: n(v.max) }
}

export function cleanCollision(raw: unknown): CollisionTypeId {
  return str(raw).trim()
}

export function cleanCollisionBox(raw: unknown): CollisionBox | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const v = raw as Record<string, unknown>
  const clamp01 = (val: unknown, fallback: number) =>
    typeof val === 'number' && Number.isFinite(val) ? Math.min(1, Math.max(0, val)) : fallback
  const x = clamp01(v.x, 0)
  const y = clamp01(v.y, 0)
  const w = Math.max(0.02, Math.min(1 - x, clamp01(v.w, 1 - x)))
  const h = Math.max(0.02, Math.min(1 - y, clamp01(v.h, 1 - y)))
  if (x <= 0.001 && y <= 0.001 && w >= 0.999 && h >= 0.999) return undefined
  return { x, y, w, h }
}

function cleanStateRule(raw: unknown): ObjectStateRule | null {
  const v = obj(raw)
  const flag = str(v.flag).trim()
  if (!flag) return null
  const matchRaw = str(v.match)
  const match: ObjectStateMatch = matchRaw === 'is_not_set' || matchRaw === 'equals' ? matchRaw : 'is_set'
  return {
    id: str(v.id) || crypto.randomUUID(),
    name: str(v.name),
    priority: typeof v.priority === 'number' ? v.priority : 0,
    flag,
    match,
    value: v.value !== undefined ? (typeof v.value === 'boolean' || typeof v.value === 'number' ? v.value : String(v.value)) : undefined,
    image: str(v.image) || undefined,
    collision: typeof v.collision === 'string' ? cleanCollision(v.collision) : undefined,
    opacity: typeof v.opacity === 'number' ? Math.min(1, Math.max(0, v.opacity)) : undefined,
    visible: v.visible !== undefined ? Boolean(v.visible) : undefined
  }
}

export function cleanStateRules(raw: unknown): ObjectStateRule[] {
  return Array.isArray(raw) ? raw.map(cleanStateRule).filter((r): r is ObjectStateRule => r !== null) : []
}

function cleanLayer(raw: unknown): MapLayer | null {
  const v = obj(raw)
  const rawOpacity = typeof v.opacity === 'number' && Number.isFinite(v.opacity) && v.opacity > 0 ? v.opacity : 1
  const opacity = Math.min(1, Math.max(0.05, rawOpacity))
  const base: LayerBase = { id: str(v.id) || crypto.randomUUID(), name: str(v.name, 'Layer'), visible: v.visible !== false, opacity, offset: point(v.offset), zoom: cleanZoom(v.zoom) }
  const type = findMapLayerType(str(v.kind))
  return type ? type.clean(v, base) : null
}

export function cleanLayers(raw: unknown): MapLayer[] {
  return Array.isArray(raw) ? raw.map(cleanLayer).filter((l): l is MapLayer => l !== null) : []
}

function cleanTileset(raw: unknown): Tileset | null {
  const v = obj(raw)
  if (!str(v.image)) return null
  return { id: str(v.id) || crypto.randomUUID(), name: str(v.name, 'Tileset'), image: str(v.image), first: Math.max(1, Math.round(num(v.first, 1))), tile: size(v.tile), columns: Math.max(1, Math.round(num(v.columns, 1))), count: Math.max(0, Math.round(num(v.count, 0))), margin: num(v.margin, 0), spacing: num(v.spacing, 0), ...cleanTileCollision(v.collision) }
}

function cleanTileCollision(raw: unknown): Pick<Tileset, 'collision'> {
  const entries = Object.entries(obj(raw))
    .map(([index, type]) => [Number(index), str(type).trim()] as const)
    .filter(([index, type]) => Number.isSafeInteger(index) && index >= 0 && type)
  return entries.length ? { collision: Object.fromEntries(entries) } : {}
}

export function cleanForm(raw: unknown): ShapeForm | null {
  const v = obj(raw)
  if (v.kind === 'box') return { kind: 'box', ...point(v), w: Math.max(0, num(v.w, 0)), h: Math.max(0, num(v.h, 0)) }
  if (v.kind === 'outline' && Array.isArray(v.points) && v.points.length >= 3) return { kind: 'outline', points: v.points.map(point) }
  return null
}

export function cleanShapes(raw: unknown): Record<string, ShapeForm> {
  const shapes: Record<string, ShapeForm> = {}
  for (const [key, form] of Object.entries(obj(raw))) {
    const f = cleanForm(form)
    if (f) shapes[key] = f
  }
  return shapes
}

export type StandMaps = Record<string, Record<string, Standing>>

export function offMaps(stand: StandMaps, actor: string): StandMaps {
  return Object.fromEntries(Object.entries(stand).map(([map, list]) => [map, Object.fromEntries(Object.entries(list).filter(([who]) => who !== actor))]))
}

/** The map layer the first of `actors` standing on `map` is in; null when none of them stands there. */
export function layerOfAny(stand: StandMaps, map: string, actors: readonly string[]): string | null {
  for (const actor of actors) {
    const standing = stand[map]?.[actor]
    if (standing) return standing.layer
  }
  return null
}

export function standOn(stand: StandMaps, actor: string, map: string, standing: Standing): StandMaps {
  const off = offMaps(stand, actor)
  return { ...off, [map]: { ...(off[map] ?? {}), [actor]: standing } }
}

export function placeSpot(use: WorldMapUse | null | undefined, place: string, doorId?: string): MapSpot | null {
  const entry = use?.entrances?.[place]
  const door = doorId ? entry?.doors.find(d => d.id === doorId) : entry?.doors[0]
  if (!use || !entry || !door) return null
  const center = entranceSpot(use.instance, entry)
  return { layer: center.layer, at: { x: center.at.x + door.approach.x, y: center.at.y + door.approach.y } }
}

export function cleanStand(raw: unknown): Record<string, Standing> {
  return Object.fromEntries(Object.entries(obj(raw)).flatMap(([sheet, v]) => (str(obj(v).layer) ? [[sheet, { layer: str(obj(v).layer), at: point(obj(v).at) }]] : [])))
}

export function cleanTriggers(raw: unknown): TriggerDef[] {
  return Array.isArray(raw) ? raw.map((t) => cleanTrigger(t, cleanForm(obj(t).shape))).filter((t): t is TriggerDef => t !== null) : []
}

export function cleanSpawnPoints(raw: unknown): MapSpawnPoint[] {
  return Array.isArray(raw)
    ? raw.flatMap((p) => {
        const v = obj(p)
        return str(v.id) ? [{ id: str(v.id), label: str(v.label), at: point(v.at), ...(v.isDefault === true ? { isDefault: true } : {}) }] : []
      })
    : []
}

/** What is placed in a space, as stored on its map layer (each list only when it holds something). */
export function cleanSpaceThings(v: Record<string, unknown>): SpaceThings {
  const shapes = cleanShapes(v.shapes)
  const triggers = cleanTriggers(v.triggers)
  const spawners = cleanSpawners(v.spawners)
  const spawnPoints = cleanSpawnPoints(v.spawnPoints)
  const links = cleanLinks(v.links)
  return {
    ...(Object.keys(shapes).length ? { shapes } : {}),
    ...(triggers.length ? { triggers } : {}),
    ...(spawners.length ? { spawners } : {}),
    ...(spawnPoints.length ? { spawnPoints } : {}),
    ...(links.length ? { links } : {}),
    ...cleanFarPicture(v.farPicture)
  }
}

function cleanFarPicture(raw: unknown): Pick<SpaceThings, 'farPicture'> {
  const v = obj(raw)
  const box = obj(v.box)
  const image = str(v.image)
  return image ? { farPicture: { image, box: { ...point(box), ...size(box) } } } : {}
}

function cleanGating(raw: unknown): Record<string, ConditionGating> {
  const out: Record<string, ConditionGating> = {}
  for (const [k, v] of Object.entries(obj(raw))) {
    const o = obj(v)
    const needsFlag = str(o.needsFlag).trim()
    const hiddenIfFlag = str(o.hiddenIfFlag).trim()
    if (needsFlag || hiddenIfFlag) {
      out[k] = {
        ...(needsFlag ? { needsFlag } : {}),
        ...(hiddenIfFlag ? { hiddenIfFlag } : {})
      }
    }
  }
  return out
}

export interface WorldMapRead {
  uses: WorldMapUse[]
  errors: string[]
}

export function mapRows(raw: unknown): Record<string, unknown>[] {
  const list = obj(raw).maps
  if (!Array.isArray(list)) throw new Error('Invalid world map list')
  return list.map(obj)
}

function mapReference(row: Record<string, unknown>, seen: Set<string>): string {
  const id = row.map
  if (typeof id !== 'string' || !id || seen.has(id)) throw new Error('Missing or duplicate world map: ' + String(id))
  seen.add(id)
  return id
}

export function attachedMapIds(raw: unknown): string[] {
  const seen = new Set<string>()
  return mapRows(raw).map(row => mapReference(row, seen))
}

export function readWorldMaps(raw: unknown): WorldMapRead {
  const seen = new Set<string>()
  const uses: WorldMapUse[] = []
  const errors: string[] = []
  for (const [index, row] of mapRows(raw).entries()) {
    try {
      const id = mapReference(row, seen)
      uses.push(cleanMapUse(row, id))
    } catch (err) {
      errors.push(String(row.map ?? '#' + (index + 1)) + ': ' + (err instanceof Error ? err.message : String(err)))
    }
  }
  return { uses, errors }
}

export function cleanMapUses(raw: unknown): WorldMapUse[] {
  const { uses, errors } = readWorldMaps(raw)
  if (errors.length) throw new Error(errors.join('\n'))
  return uses
}

function attachmentMap(row: Record<string, unknown>, id: string): MapData {
  if (!Object.hasOwn(row, 'instance')) throw new Error('World map content is absent. Check the World map ownership conversion.')
  const instance = obj(row.instance)
  if (typeof instance.id !== 'string' || !instance.id) throw new Error('World copy has no valid instance.id.')
  if (instance.id !== id) throw new Error('World copy has instance.id "' + instance.id + '", expected "' + id + '".')
  return cleanMap(instance, id)
}

function cleanMapUse(u: Record<string, unknown>, id: string): WorldMapUse {
  if (u.templateHashes !== undefined && (!u.templateHashes || typeof u.templateHashes !== 'object' || Array.isArray(u.templateHashes))) {
    throw new Error('Invalid template hashes')
  }
  if (!str(u.template)) throw new Error('It does not say which map it was made from. Say yes to the data conversion to bring this world up to date.')
  const leadsTo = Object.fromEntries(Object.entries(obj(u.leadsTo)).flatMap(([template, map]) => (str(map) ? [[template, str(map)]] : [])))
  return {
    map: id,
    template: str(u.template),
    ...(Object.keys(leadsTo).length ? { leadsTo } : {}),
    instance: attachmentMap(u, id),
    templateHashes: u.templateHashes === undefined ? undefined : Object.fromEntries(Object.entries(obj(u.templateHashes)).map(([k, v]) => [k, str(v)])),
    ...readGeography(u),
    stand: cleanStand(u.stand),
    tokenInteractions: Object.fromEntries(Object.entries(obj(u.tokenInteractions)).map(([id, points]) => [id, cleanInteractionPoints(points)])),
    layerGating: cleanGating(u.layerGating),
    propGating: cleanGating(u.propGating),
    layers: cleanUseLayers(u.layers),
    layerOf: cleanLayerOf(u.layerOf)
  }
}

function cleanUseLayers(raw: unknown): MapUseLayer[] {
  const list = Array.isArray(raw) ? raw.map(obj).filter((l) => str(l.id)) : []
  const ids = new Set(list.map((l) => str(l.id)))
  return list.map((l) => ({
    id: str(l.id),
    name: str(l.name).trim() || 'Layer',
    parent: str(l.parent) && ids.has(str(l.parent)) && str(l.parent) !== str(l.id) ? str(l.parent) : null,
    gating: cleanGating({ g: l.gating }).g ?? {}
  }))
}

function cleanLayerOf(raw: unknown): Record<string, string> {
  return Object.fromEntries(Object.entries(obj(raw)).filter((e): e is [string, string] => typeof e[1] === 'string' && Boolean(e[1])))
}

export function cleanLinks(raw: unknown): Wire[] {
  return (Array.isArray(raw) ? raw.map(obj) : []).flatMap((l): Wire[] => {
    const from = str(l.from)
    const to = str(l.to)
    const signal = str(l.signal).trim()
    const act = obj(l.act)
    const kind = wireActKind(str(act.type))
    if (!from || !to || from === to || !signal || !kind) return []
    const id = str(l.id) || crypto.randomUUID()
    const when = Array.isArray(l.when) ? l.when.filter((rule): rule is ConditionDef => !!str(obj(rule).type)) : []
    const action: WireAct = { ...act, type: kind.type }
    if (act.body) action.body = cleanStoryboardBinding(obj(act.body), '', 'wire_' + id)
    return [{ id, from, to, signal, act: action, when }]
  })
}

function cleanSpawner(raw: unknown): CreatureSpawner | null {
  const v = obj(raw)
  const monsterId = str(v.monsterId).trim()
  if (!monsterId) return null
  const id = str(v.id) || crypto.randomUUID()
  const name = str(v.name, monsterId)
  const at = point(v.at)
  const scale = typeof v.scale === 'number' && v.scale > 0 ? v.scale : 1
  const facing = typeof v.facing === 'number' ? (v.facing % 360) : 0
  const faction = str(v.faction) || undefined
  const disp = str(v.disposition).toLowerCase()
  const disposition: CreatureDisposition = disp === 'friendly' || disp === 'neutral' ? disp : 'hostile'

  const sw = str(v.spawnWhen).toLowerCase()
  const spawnWhen: SpawnerTriggerMode =
    sw === 'proximity' || sw === 'on_flag' || sw === 'action_only' ? sw : 'map_load'
  const triggerRadius = typeof v.triggerRadius === 'number' && v.triggerRadius > 0 ? v.triggerRadius : 128
  const spawnFlag = str(v.spawnFlag) || undefined

  const rw = str(v.resetWhen).toLowerCase()
  const resetWhen: SpawnerResetMode =
    rw === 'never' || rw === 'on_rest' || rw === 'on_flag' || rw === 'action_only' || rw === 'on_map_enter' ? rw : 'never'
  const resetFlag = str(v.resetFlag) || undefined

  const lootTableId = str(v.lootTableId) || undefined

  return {
    id,
    name,
    monsterId,
    interactionPoints: cleanInteractionPoints(v.interactionPoints),
    at,
    scale,
    facing,
    faction,
    disposition,
    spawnWhen,
    triggerRadius: spawnWhen === 'proximity' ? triggerRadius : undefined,
    spawnFlag: spawnWhen === 'on_flag' ? spawnFlag : undefined,
    resetWhen,
    resetFlag: resetWhen === 'on_flag' ? resetFlag : undefined,
    lootTableId
  }
}

/** The middle of a map, in map pixels. */
export const mapCenter = (map: MapSpace): Point => boundsCenter(mapBounds(map))

/** A new spawner of `monster` at a spot, hostile, spawning when the map loads and never resetting. */
export function newCreatureSpawner(monster: { id: string; name: string }, at: Point): CreatureSpawner {
  return { id: crypto.randomUUID(), name: monster.name, monsterId: monster.id, at, disposition: 'hostile', spawnWhen: 'map_load', resetWhen: 'never' }
}

export function cleanSpawners(raw: unknown): CreatureSpawner[] {
  return Array.isArray(raw) ? raw.map(cleanSpawner).filter((s): s is CreatureSpawner => s !== null) : []
}

export function mapMeta(raw: unknown, id: string): MapMeta {
  const v = obj(raw)
  const tags = cleanTagList(v.tags)
  return { id, name: str(v.name, id), ...(tags.length ? { tags } : {}), updatedAt: num(v.updatedAt, 0) }
}

const withGenerator = (raw: unknown): { generator?: MapGraph } => {
  const generator = raw === undefined ? null : cleanMapGraph(raw)
  return generator ? { generator } : {}
}

export function cleanMap(raw: unknown, id: string): MapData {
  const v = obj(raw)
  return {
    ...mapMeta(raw, id),
    tile: size(v.tile),
    tilesets: Array.isArray(v.tilesets) ? v.tilesets.map(cleanTileset).filter((t): t is Tileset => t !== null) : [],
    layers: cleanLayers(v.layers),
    ...withGenerator(v.generator)
  }
}

export function placeRef(id: string): { world: string; key: string } {
  const [world = '', , key = ''] = id.split('/')
  return { world, key }
}

export const placeId = (world: string, key: string) => `${world}/${PLACE_TYPE_KEY}/${key}`

export function childLayers(layer: MapLayer): MapLayer[] | null {
  return 'layers' in layer ? layer.layers : null
}

export const withChildren = (layer: MapLayer, layers: MapLayer[]): MapLayer => ({ ...layer, layers }) as MapLayer

/** The first visible image layer's picture, searching inside groups and map layers. */
export function firstLayerImage(layers: readonly MapLayer[]): string | null {
  for (const layer of layers) {
    if (!layer.visible) continue
    if (layer.kind === 'image' && layer.image) return layer.image
    const kids = childLayers(layer)
    const nested = kids ? firstLayerImage(kids) : null
    if (nested) return nested
  }
  return null
}

export type Flags = Record<string, string | number | boolean>

export function placeContext(use: WorldMapUse, places: Record<string, Record<string, unknown>>, inside: string | null, flags: Flags): MapData {
  const hidden = new Set(Object.entries(use.entrances ?? {}).flatMap(([key, entry]) =>
    parentOf(places, key) !== inside || !layerOn(use, mapThingKey(PLACE_THING, key), flags) ? [entry.object] : []))
  if (!hidden.size) return use.instance
  const visible = (layers: MapLayer[]): MapLayer[] => layers.filter(layer => !hidden.has(layer.id)).map(layer => {
    const children = childLayers(layer)
    return children ? withChildren(layer, visible(children)) : layer
  })
  return { ...use.instance, layers: visible(use.instance.layers) }
}

export function mapInPlay(map: MapData, use: WorldMapUse, flags: Flags, own: (object: string) => Flags, overrides?: Record<string, { visible?: boolean; collision?: CollisionTypeId }>): MapData {
  const layers = map.layers
  const entrances = new Map(Object.values(use.entrances ?? {}).map(entry => [entry.object, entry]))
  const states = new Map(mapObjects(layers).map((o) => [o.id, resolveObjectState(o, { ...flags, ...own(o.id) })]))
  const shown = (layer: MapLayer): MapLayer => {
    const gated = checkConditionGating(use.layerGating?.[layer.id], flags) && checkConditionGating(use.propGating?.[layer.id], flags) && layerOn(use, mapThingKey(PROP_THING, layer.id), flags)
    const state = states.get(layer.id)
    const children = childLayers(layer)
    const next = children ? withChildren(layer, children.map(shown)) : layer
    const changed = state ? ({ ...next, image: state.image, collision: state.collision, opacity: state.opacity } as MapLayer) : next
    const override = overrides?.[layer.id]
    const visible = (override?.visible ?? layer.visible) && gated && (state?.visible ?? true)
    const entrance = entrances.get(layer.id)
    if (changed.kind === 'object' && entrance) {
      return { ...changed, visible, states: [], collision: entrance.collision }
    }
    if (changed.kind === 'object' && override?.collision !== undefined) {
      return { ...changed, visible, collision: override.collision }
    }
    return { ...changed, visible }
  }
  return { ...map, layers: layers.map(shown) }
}

export function changeLayer(layers: MapLayer[], id: string, fn: (layer: MapLayer) => MapLayer | null): MapLayer[] {
  return layers.flatMap((l) => {
    if (l.id === id) {
      const next = fn(l)
      return next ? [next] : []
    }
    const children = childLayers(l)
    return children ? [withChildren(l, changeLayer(children, id, fn))] : [l]
  })
}

export function moveLayer(layers: MapLayer[], id: string, to: number): MapLayer[] {
  const at = layers.findIndex((l) => l.id === id)
  if (at >= 0) {
    const next = [...layers]
    const [item] = next.splice(at, 1)
    next.splice(Math.max(0, Math.min(to, next.length)), 0, item)
    return next
  }
  return layers.map((l) => {
    const children = childLayers(l)
    return children ? withChildren(l, moveLayer(children, id, to)) : l
  })
}

export function findLayer(layers: MapLayer[], id: string): MapLayer | null {
  for (const l of layers) {
    if (l.id === id) return l
    const inside = findLayer(childLayers(l) ?? [], id)
    if (inside) return inside
  }
  return null
}

export function moveInto(layers: MapLayer[], id: string, group: string | null): MapLayer[] {
  const layer = findLayer(layers, id)
  if (!layer || layer.id === group || (group && findLayer(childLayers(layer) ?? [], group))) return layers
  const without = changeLayer(layers, id, () => null)
  return group ? changeLayer(without, group, (g) => withChildren(g, [...(childLayers(g) ?? []), layer])) : [...without, layer]
}

export function groupsIn(layers: MapLayer[]): GroupLayerData[] {
  return layers.flatMap((l) => {
    const inside = childLayers(l)
    return inside ? [l as GroupLayerData, ...groupsIn(inside)] : []
  })
}

export interface PlaceNode {
  key: string
  name: string
  shaped: boolean
  children: PlaceNode[]
}

export function placeTree(places: Record<string, Record<string, unknown>>, bindings: Record<string, PlaceEntrance>): PlaceNode[] {
  const parentOf = (key: string): string | null => {
    const inside = places[key]?.Inside
    return typeof inside === 'string' && inside && inside !== key && inside in places ? inside : null
  }
  const rooted = (key: string): boolean => {
    const seen = new Set<string>()
    for (let at: string | null = key; at; at = parentOf(at)) {
      if (seen.has(at)) return false
      seen.add(at)
    }
    return true
  }
  const leaf = (key: string): PlaceNode => ({ key, name: typeof places[key]?.Name === 'string' && places[key].Name ? String(places[key].Name) : key, shaped: key in bindings, children: [] })
  const node = (key: string): PlaceNode => ({
    ...leaf(key),
    children: Object.keys(places)
      .filter((k) => parentOf(k) === key)
      .map(node)
      .sort((a, b) => a.name.localeCompare(b.name))
  })
  return Object.keys(places)
    .filter((k) => !parentOf(k) || !rooted(k))
    .map((k) => (rooted(k) ? node(k) : leaf(k)))
    .sort((a, b) => a.name.localeCompare(b.name))
}

export function layerNames(layers: MapLayer[]): string[] {
  return layers.flatMap((l) => [l.name, ...layerNames(childLayers(l) ?? []).map((n) => `${l.name} › ${n}`)])
}

export function placePath(places: Record<string, Record<string, unknown>>, key: string): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (let at: unknown = key; typeof at === 'string' && at in places && !seen.has(at); at = places[at]?.Inside) {
    seen.add(at)
    out.unshift(at)
  }
  return out
}

export function regionPath(regions: Record<string, Record<string, unknown>>, key: string): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (let at: unknown = key; typeof at === 'string' && at in regions && !seen.has(at); at = regions[at]?.Parent) {
    seen.add(at)
    out.unshift(at)
  }
  return out
}

export function regionTree(regions: Record<string, Record<string, unknown>>, painted: ReadonlySet<string>): PlaceNode[] {
  const parentOf = (key: string): string | null => {
    const p = regions[key]?.Parent
    return typeof p === 'string' && p && p !== key && p in regions ? p : null
  }
  const rooted = (key: string): boolean => {
    const seen = new Set<string>()
    for (let at: string | null = key; at; at = parentOf(at)) {
      if (seen.has(at)) return false
      seen.add(at)
    }
    return true
  }
  const leaf = (key: string): PlaceNode => ({
    key,
    name: typeof regions[key]?.Name === 'string' && regions[key].Name ? String(regions[key].Name) : key,
    shaped: painted.has(key),
    children: []
  })
  const node = (key: string): PlaceNode => ({
    ...leaf(key),
    children: Object.keys(regions)
      .filter((k) => parentOf(k) === key)
      .map(node)
      .sort((a, b) => a.name.localeCompare(b.name))
  })
  return Object.keys(regions)
    .filter((k) => !parentOf(k) || !rooted(k))
    .map((k) => (rooted(k) ? node(k) : leaf(k)))
    .sort((a, b) => a.name.localeCompare(b.name))
}

export function placeBreadcrumbNames(
  places: Record<string, Record<string, unknown>>,
  regions: Record<string, Record<string, unknown>>,
  key: string
): string[] {
  const pPath = placePath(places, key)
  let rKey = ''
  for (let i = pPath.length - 1; i >= 0; i--) {
    const candidate = places[pPath[i]]?.Region
    if (typeof candidate === 'string' && candidate && candidate in regions) {
      rKey = candidate
      break
    }
  }
  const rNames = rKey ? regionPath(regions, rKey).map((rk) => String(regions[rk]?.Name || rk)) : []
  const pNames = pPath.map((pk) => String(places[pk]?.Name || pk))
  return [...rNames, ...pNames]
}

export function localPlaceMermaid(places: Record<string, Record<string, unknown>>, currentKey: string): string | null {
  const cur = places[currentKey]
  if (!cur) return null
  const safeId = (k: string) => `p_${k.replace(/[^a-zA-Z0-9_]/g, '_')}`
  const safeLabel = (s: string) => s.replace(/"/g, "'").replace(/\r?\n/g, ' ').trim()
  const nameOf = (k: string) => safeLabel(String(places[k]?.Name || k))

  const exitsRaw = Array.isArray(cur.Exits) ? cur.Exits : []
  const exits = exitsRaw
    .map((raw) => {
      if (typeof raw === 'string') return { text: raw.trim(), ref: null as string | null }
      if (!raw || typeof raw !== 'object') return null
      const r = raw as { text?: unknown; ref?: unknown }
      const text = typeof r.text === 'string' ? r.text.trim() : ''
      const ref = typeof r.ref === 'string' && r.ref.trim() ? r.ref.trim() : null
      return text || ref ? { text: text || 'exit', ref } : null
    })
    .filter((e): e is { text: string; ref: string | null } => e !== null)

  const parentKey = typeof cur.Inside === 'string' && cur.Inside && cur.Inside !== currentKey && cur.Inside in places ? cur.Inside : null
  if (!parentKey && !exits.length) return null

  const curId = safeId(currentKey)
  const lines: string[] = ['flowchart LR']
  if (parentKey) {
    lines.push(`  subgraph ${safeId(parentKey)}["${nameOf(parentKey)}"]`)
    lines.push(`    ${curId}["${nameOf(currentKey)} (HERE)"]`)
    lines.push('  end')
  } else {
    lines.push(`  ${curId}["${nameOf(currentKey)} (HERE)"]`)
  }

  exits.forEach((ex, idx) => {
    const edgeLabel = safeLabel(ex.text)
    if (ex.ref && ex.ref in places) {
      const targetId = safeId(ex.ref)
      lines.push(`  ${curId} -->|"${edgeLabel}"| ${targetId}["${nameOf(ex.ref)}"]`)
    } else if (ex.ref) {
      const targetId = safeId(ex.ref)
      lines.push(`  ${curId} -->|"${edgeLabel}"| ${targetId}["${safeLabel(ex.ref)}"]`)
    } else {
      lines.push(`  ${curId} -->|"${edgeLabel}"| exit_${idx}["${edgeLabel}"]`)
    }
  })

  return lines.join('\n')
}

function worldPlaceKey(ref: string, world: string): string {
  const part = worldPart(ref)
  return part && part.world === world && part.segment === PLACE_TYPE_KEY ? part.id : ''
}

function placeLinkKey(ref: string, world: string): string {
  const clean = ref.replace(/^"|"$/g, '')
  const full = placeRef(clean)
  return full.key && full.world === world ? full.key : recordKey(clean)
}

export function placesOnMap(uses: WorldMapUse[], map: string, keys: string[]): string[] {
  return keys.filter(key => uses.some(use => use.entrances?.[key]?.doors.some(door => door.destination === map)))
}

export function placesIn(where: string, world: string, places: Record<string, unknown>): string[] {
  const refs = refsIn(where)
  return [
    ...refs.filter((r) => r.kind === WORLD_LINK_KIND).map((r) => worldPlaceKey(r.ref, world)),
    ...refs.filter((r) => r.kind === PLACE_TYPE_KEY).map((r) => placeLinkKey(r.ref, world))
  ].filter((key) => key && key in places)
}

/** The space with `id` as its far picture, showing all of it as it is now, or none. */
export function withFarPicture(space: MapSpace, id: string | null): MapSpace {
  const { farPicture: _old, ...rest } = space
  return id ? { ...rest, farPicture: { image: id, box: mapBounds(space) } } : rest
}

/** Every picture a map (or one space of it, with its far picture) draws. */
export function mapPictureIds(map: Pick<MapData, 'tilesets' | 'layers'> & Pick<SpaceThings, 'farPicture'>): string[] {
  return [...new Set([...map.tilesets.map((t) => t.image), ...map.layers.flatMap((l) => mapLayerType(l).pictures(l)), map.farPicture?.image ?? ''])].filter(Boolean)
}
