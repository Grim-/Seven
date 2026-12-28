import type { Point, ShapeForm } from '@shared/shapes'
import type { WorldMapUse } from '@shared/maps'
import type { WorldEntity } from '@shared/world'
import type { WorldNpc } from '@shared/worldNpcs'
import type { StampBrush } from '../AtlasToolDock'
import { MapTool, WORLD_STUDIO_DOMAIN, type MapToolContext } from './MapTool'

/** Everything World Studio's atlas gives a tool: the shared map context, for the world's own copy of the map, and the world's own things. */
export interface AtlasToolContext extends MapToolContext {
  world: string
  /** How the world uses the map: its regions, entrances, triggers and links. */
  use: WorldMapUse
  /** Stacking class keeping tool layers over the atlas's own canvas layers. */
  layerClass: string
  regions: Record<string, WorldEntity>
  places: Record<string, WorldEntity>
  selectedRegion: string | null
  selectedPlace: string | null
  /** The world's NPC templates and archetypes. */
  templateNpcs: WorldNpc[]
  showVoronoi: boolean
  toggleVoronoi(): void
  selectRegion(key: string): void
  selectPlace(key: string): void
  panTo(at: Point): void
  /** Names a new region and paints its territory. */
  startCreateRegion(): void
  /** Picks artwork for a new place and places its entrance. */
  startCreatePlace(): void
  /** Stamps NPCs or bestiary creatures at a spot. */
  stamp(brush: StampBrush, at: Point): void
  /** Adds a Trigger Zone with the drawn shape and opens its panel. */
  addTrigger(shape: ShapeForm): void
  /** Stations a character sheet at a spot. */
  stationCharacter(at: Point): void
  /** Returns to the fallback tool once a one-time placement is done. */
  done(): void
}

/** A World Studio tool: the world's own things (its cast, places, regions, triggers and links). */
export abstract class AtlasTool<Opts extends object = Record<string, never>> extends MapTool<Opts, AtlasToolContext> {
  readonly domain: string = WORLD_STUDIO_DOMAIN
}
