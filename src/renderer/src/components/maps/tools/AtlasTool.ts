import type { Point } from '@shared/shapes'
import type { WorldMapUse } from '@shared/maps'
import type { CharacterSheet } from '@shared/types'
import type { WorldEntity } from '@shared/world'
import type { WorldNpc } from '@shared/worldNpcs'
import type { StampBrush } from '../AtlasToolDock'
import { MapTool, WORLD_STUDIO_DOMAIN, type MapToolContext, type PropPlacement } from './MapTool'

/** A newly named Region waiting for its first painted stroke to create its World record. */
export interface PendingRegion {
  key: string
  name: string
  parent: string
}

/** Target Place being bound to a physical map object by `PlaceTool`. */
export interface PlaceEntranceTarget {
  key: string
  name: string
  parent: string | null
  existing: boolean
}

/** Everything World Studio's atlas gives a tool: the shared map context, for the world's own copy of the map, and the world's own things. */
export interface AtlasToolContext extends MapToolContext {
  world: string
  /** What Place interior this map space is currently inside (`null` on overworld / exterior maps). */
  inside: string | null
  /** How the world uses the map: its regions, entrances, triggers and links. */
  use: WorldMapUse
  /** Keys of all Places across the world that already have a map object bound. */
  boundPlaces: ReadonlySet<string>
  /** Stacking class keeping tool layers over the atlas's own canvas layers. */
  layerClass: string
  regions: Record<string, WorldEntity>
  places: Record<string, WorldEntity>
  selectedRegion: string | null
  selectedPlace: string | null
  /** The world's NPC templates and archetypes. */
  templateNpcs: WorldNpc[]
  /** Character sheets available to station on the map. */
  sheets: readonly Pick<CharacterSheet, 'id' | 'title' | 'image'>[]
  showVoronoi: boolean
  /** True when the Regions canvas layer is visible and unlocked for painting. */
  canPaintRegions: boolean
  /** True when Places and Props layers allow placing a Place entrance. */
  canPlaceEntrances: boolean
  toggleVoronoi(): void
  selectRegion(key: string): void
  selectPlace(key: string): void
  panTo(at: Point): void
  /** True when `key`'s map group/layer is currently active and unlocked for cell edits. */
  regionEnabled(key: string): boolean
  /** Prompts for a new Region name and arms `RegionTool` (or passes the named target to `onNamed`). */
  startCreateRegion(parent?: string, onNamed?: (pending: PendingRegion) => void): void
  /** Commits an updated `cellRegions` map to `studio.history` (and creates `pending`'s Region record on first stroke). */
  applyRegionOwners(nextOwners: Record<string, string>, label: string, pending?: PendingRegion | null): Promise<void>
  /** Arms `PlaceTool` to create or bind a Place entrance. */
  startCreatePlace(regionKey?: string, insideKey?: string | null): void
  /** Places a prop and binds `target` to it as a Place entrance in one atomic save step. */
  placeEntranceObject(target: PlaceEntranceTarget, placement: PropPlacement): Promise<void>
  /** Stamps NPCs or bestiary creatures at a spot. */
  stamp(brush: StampBrush, at: Point): void
  /** Stations a specific character sheet at `at` on the current map space. */
  placeCharacterSheet(sheetId: string, at: Point): void
  /** Opens the full station-a-character picker modal at `at`. */
  stationCharacter(at: Point): void
  /** Returns to the fallback tool once a one-time placement is done. */
  done(): void
}

/** A World Studio tool: the world's own things (its cast, places, regions). */
export abstract class AtlasTool<Opts extends object = Record<string, never>> extends MapTool<Opts, AtlasToolContext> {
  readonly domain: string = WORLD_STUDIO_DOMAIN
}
