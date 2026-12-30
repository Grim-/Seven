import type { CompendiumRef } from '@shared/compendium'
import type { CollisionTypeDef } from '@shared/game/core/catalog'
import type { PredefinedObject } from '@shared/game/predefinedObjects'
import { objectLayerFrom, type StoredMapObject } from '@shared/game/mapObjects'
import type { MapData, MapSpace, ObjectLayerData, TileLayerData, Tileset } from '@shared/maps'
import type { MapGraph } from '@shared/mapGraphs'
import { transformedSize, type MapTransform } from '@shared/graphTypes'
import type { GraphApply } from '@shared/mapGen/graphApply'
import type { Point, ShapeForm } from '@shared/shapes'
import type { SpriteAtlasMeta, SpritePivot } from '@shared/spriteAtlas'
import { CanvasTool, type ToolProps } from '../../canvasEditor/toolRegistry'
import type { StampBrush } from '../AtlasToolDock'
import type { CellLook } from '../cells/cellPaths'
import type { TerrainCatalog } from '../TilesetTileThumb'
import type { MapBrush } from './brushes/MapBrush'
import type { CellEditHost } from './cellTools'
import type { ActiveTerrainStamp, GeneratedMap } from './MapStudioTool'
import { propOffsetForAnchor } from './propPlacement'
import type { ToolPaletteSection } from './toolPalette'
import type { TrimHost } from './trimMap'

/** One prop to place: which, the palette value it came from, where (its pivot/center anchor), and how. */
export interface PropPlacement {
  prop: PredefinedObject | StoredMapObject
  template: string
  at: Point
  scale: number
  rotation: number
  flip: boolean
  pivot?: SpritePivot
}

/** The map object a placement makes, positioned so its pivot (default center) lands directly on `p.at`. */
export function placedProp(p: PropPlacement): ObjectLayerData {
  const offset = propOffsetForAnchor(p.at, p.prop.size, p.scale, p.pivot)
  return { ...objectLayerFrom(p.prop, offset), template: p.template, scale: p.scale, rotation: p.rotation, ...(p.flip ? { flip: true } : {}) }
}

/** The domain of the tools Map Studio and World Studio share: one class each, listed by both studios. */
export const SHARED_MAP_TOOLS = 'map'

/**
 * What a studio editing a map gives its tools. Map Studio's context edits the map **template** (the map file); World
 * Studio's edits the world's own **instance** of the map (its lived-in copy). A tool only asks its context to change
 * things and never knows which of the two it is editing, so no tool can reach the other: a template reaches a world only
 * through that world's explicit update from its template.
 */
export interface MapToolContext extends CellEditHost {
  /** The space worked on: one map layer of the map, at its own 0,0. */
  map: MapSpace
  /** The latest space worked on, for work that runs between renders. */
  current(): MapSpace
  /** Changes the space worked on without a new undo step (live strokes); pass an updater so unheld chunks pin and retry. */
  change(next: MapSpace | ((current: MapSpace) => MapSpace)): void
  /** Stages a live stroke frame into `HeldMap` without re-rendering studio chrome until `settleStroke()`. */
  stageStroke(edit: (current: MapSpace) => MapSpace): void
  /** Commits a staged live stroke to React `draft` and autosave once. */
  settleStroke(): void
  /** Changes the space worked on as one undo step; pass an updater so unheld chunks pin and retry. */
  commit(next: MapSpace | ((current: MapSpace) => MapSpace)): void
  /** Starts an undo step for changes that follow. */
  pushUndo(): void
  /**
   * Edits a tile layer's `tiles` (`tileNumber`), with `edit` giving the layer as edited for each batch. One undo step
   * unless `live` (a stroke in progress, staged quietly without `paintMade`); large edits run over several frames.
   * `reach` is how many tiles past `tiles` the edit reads and writes: the chunks it covers are loaded first.
   */
  editTiles(layerId: string, tiles: number[], edit: (layer: TileLayerData, batch: number[]) => TileLayerData, live?: boolean, reach?: number): Promise<void>
  /** Settles a finished live tile stroke (`tiles`: every tile touched), syncing `paintMade` and React `draft` once. */
  settleTiles(layerId: string, tiles: readonly number[], reach?: number): Promise<void>
  activeTileLayer: TileLayerData | null
  activeTileset: Tileset | null
  terrain: TerrainCatalog
  /** The game's collision types, which the Collision tool paints. */
  collisionTypes: readonly CollisionTypeDef[]
  openGenerator(): void
  /** Adds a tile layer to paint on and makes it the active one. */
  addTileLayer(): void
  /** Opens the map's tilesets, to add one. */
  openTilesets(): void
  /** Makes a tileset the active one (tools follow through `tilesetPicked`). */
  pickTileset(id: string): void
  zoom: number
  /** True when the studio's tile grid is visible (placement & drags snap by default; `Alt` temporarily inverts). */
  gridSnap: boolean
  /** Resolves Sprite Studio atlas metadata for an image asset id, if any. */
  atlasOf(assetId: string): SpriteAtlasMeta | undefined
  libraryObjects: StoredMapObject[]
  monsters: CompendiumRef[]
  /**
   * Places props as one undo step and selects the last one; with `more`, they join the step the stroke placing them began
   * (nothing is selected). Gives their thing keys.
   */
  placeProps(placements: PropPlacement[], more?: boolean): string[]
  /** Places spawners as `placeProps` places props. */
  placeSpawners(spawners: { monster: { id: string; name: string }; at: Point }[], more?: boolean): string[]
  /** Takes things off the map by their thing keys as one undo step (ones that must stay are left); with `more`, they join the step the stroke began. */
  removeThings(keys: string[], more?: boolean): void
  /** Opens the full place-a-prop panel at a spot. */
  askObjectAt(at: Point): void
  /** Opens the full place-a-spawner panel at a spot. */
  askSpawnerAt(at: Point): void
  /** Makes a prop template from a picture and places it. */
  addCustomProp(): void
  /** Adds a Trigger Zone with the drawn shape and opens its inspector. */
  addTrigger(shape: ShapeForm): void
  /** Selects a Trigger Zone and opens its inspector (nothing while triggers are hidden or locked). */
  pickTrigger(id: string): void
  /** Finds a linkable prop or trigger at `at` on the current map space, if any. */
  linkThingAt(at: Point): { key: string; label: string; center: Point } | null
  /** Resolves the canvas center of a linkable prop or trigger key (`prop:<id>` or `trigger:<id>`). */
  linkCenter(key: string): Point | null
  /** Human-readable name for a linkable prop or trigger key. */
  linkName(key: string): string
  /** Opens the signal wire configurator connecting `from` → `to`. */
  openWire(from: string, to: string): void
  pickTool(id: string, opts?: object): void
  isActive(toolId: string): boolean
  generate: MapGenerateHost
  trim: TrimHost
  /** Whether a layer's tile (its own column and row) is loaded: a map held a chunk at a time has only some of it loaded; what isn't is left alone. */
  holdsTile(layer: string, column: number, row: number): boolean
  /** Keeps a layer's chunks (its own `"<column>,<row>"` keys) loaded under `name`, loading those that aren't, until `releaseChunks(name)`. */
  holdChunks(layer: string, keys: readonly string[], name: string): Promise<void>
  releaseChunks(name: string): void
  /** Cancels and rolls back the active live stroke's undo step. */
  abortStroke(): void
}

/** What a studio gives the tools that run map recipes on its map (its template, or a world's instance). */
export interface MapGenerateHost {
  /** The latest map, for work that finishes between renders. */
  current(): MapData
  /** Runs a graph into the stored map a batch of chunks at a time (into the complete map `into` gives), as one undo step. */
  apply(apply: Omit<GraphApply, 'target' | 'into'>): Promise<void>
  /** The complete map (map layer) a result goes into; undefined, the map's only one. */
  into(): string | undefined
  /** Opens the full generator, on `graph` when given; what it makes comes back to a tool that places it. */
  openGenerator(graph?: MapGraph): void
  /** Opens the dockable Generate slate (recipes that make a map). */
  openGenerateSlate(): void
  /** Active 128×128 chunk keys (`"cx,cy"`) currently belonging to the map layer worked on. */
  activeChunks(): string[]
}

/**
 * A tool working on a map. Shared tools (`domain` {@link SHARED_MAP_TOOLS}) take the shared context and are listed by
 * both studios; a studio's own tools take its context. The hooks below are asked of every tool by both studios, each
 * answering for itself (none by default).
 */
/** Live generated-map stamp state exposed declaratively by any tool that places generated maps. */
export interface GenerateStampPlacement extends MapTransform {
  made: GeneratedMap
  ignoreWater: boolean
}

/** The size, in tiles, a held stamp takes up as it is turned and scaled. */
export const stampSize = (stamp: GenerateStampPlacement): { width: number; height: number } => transformedSize(stamp.made.graph.width, stamp.made.graph.height, stamp)

export abstract class MapTool<Opts extends object = Record<string, never>, Ctx extends MapToolContext = MapToolContext> extends CanvasTool<Ctx, Opts> {
  readonly domain: string = SHARED_MAP_TOOLS
  /** How loudly the map's cells (and a world's regions) are drawn while the tool is active. */
  readonly cellLook: CellLook = 'subtle'
  /**
   * The tool links props and triggers: clicking things on the canvas picks link ends, dragging between them draws a
   * wire, and picking it doesn't drop a link already being made.
   */
  readonly linksThings: boolean = false
  /** A plain drag on an empty spot draws a selection box while this tool is on. */
  readonly dragSelects: boolean = false
  /** Whether activating this tool shows the contiguous 128×128 chunk grid overlay (`+` edge slots & chunk delete). */
  readonly showsChunkGrid: boolean = false
  /** The brush the tool paints or places with, whose options it has. */
  get brush(): MapBrush<Ctx, Opts> | null {
    return null
  }

  /** What its brush holds that is gone is left out. */
  override fitted(ctx: Ctx, opts: Opts): Partial<Opts> | null {
    return this.brush?.fitted(ctx, opts) ?? null
  }

  /** Options to start the tool with from the right-click menu of a cell, or null if it isn't offered there. */
  atCell(_props: ToolProps<Ctx, Opts>, _cell: string): Partial<Opts> | null {
    return null
  }

  palette(_props: ToolProps<Ctx, Opts>): ToolPaletteSection | null {
    return null
  }

  /** Options to change when a tileset is picked, or null to leave them. */
  tilesetPicked(_tileset: Tileset, _opts: Opts): Partial<Opts> | null {
    return null
  }

  /** Options that take a generator's finished map to place, or null if the tool doesn't place maps. */
  takeGenerated(_map: GeneratedMap): Partial<Opts> | null {
    return null
  }

  /** Live generated-map stamp state held by this tool for Overview Editor stamping, or null. */
  stampPlacement(_opts: Opts): GenerateStampPlacement | null {
    return null
  }

  /** Options that arm a stamp from the generator, or null if the tool doesn't take stamps. */
  armStamp(_stamp: ActiveTerrainStamp): Partial<Opts> | null {
    return null
  }

  /** Options that take up a stamp brush picked elsewhere (the canvas menu, a Cast entry), or null if it doesn't stamp. */
  takeBrush(_brush: StampBrush): Partial<Opts> | null {
    return null
  }

  /** The stamp brush the tool holds, if it stamps. */
  brushOf(_opts: Opts): StampBrush | null {
    return null
  }
}

export type AnyMapTool = MapTool<any, any>

/** Gives the first tool that takes it what `offer` hands it (a generated map, a stamp) and picks that tool; false when none takes it. */
export function handToTool(tools: { tools: readonly AnyMapTool[]; selectTool(id: string, opts?: object): void }, offer: (tool: AnyMapTool) => object | null): boolean {
  for (const tool of tools.tools) {
    const opts = offer(tool)
    if (!opts) continue
    tools.selectTool(tool.id, opts)
    return true
  }
  return false
}

/** Map Studio's own tools' domain (terrain painting and generating). */
export const MAP_STUDIO_DOMAIN = 'map-blueprint'
/** World Studio's own tools' domain (its cast). */
export const WORLD_STUDIO_DOMAIN = 'world-atlas'
/** The tools Map Studio lists: the shared ones and its own. */
export const MAP_STUDIO_TOOLS = [SHARED_MAP_TOOLS, MAP_STUDIO_DOMAIN] as const
/** The tools World Studio lists: the shared ones and its own. */
export const WORLD_STUDIO_TOOLS = [SHARED_MAP_TOOLS, WORLD_STUDIO_DOMAIN] as const
