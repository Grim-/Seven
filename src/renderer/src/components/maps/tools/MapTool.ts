import type { CompendiumRef } from '@shared/compendium'
import type { PredefinedObject } from '@shared/game/predefinedObjects'
import { objectLayerFrom, type StoredMapObject } from '@shared/game/mapObjects'
import type { MapData, MapSpace, ObjectLayerData, Tileset } from '@shared/maps'
import type { MapGraph } from '@shared/mapGraphs'
import type { GraphApply } from '@shared/mapGen/graphApply'
import type { Point } from '@shared/shapes'
import { CanvasTool, type ToolProps } from '../../canvasEditor/toolRegistry'
import type { StampBrush } from '../AtlasToolDock'
import type { CellLook } from '../cells/cellPaths'
import type { CellEditHost } from './cellTools'
import type { ActiveTerrainStamp, GeneratedMap } from './MapStudioTool'
import type { ToolPaletteSection } from './toolPalette'
import type { TrimHost } from './trimMap'

/** One prop to place: which, the palette value it came from, where (its top-left), and how. */
export interface PropPlacement {
  prop: PredefinedObject | StoredMapObject
  template: string
  at: Point
  scale: number
  rotation: number
  flip: boolean
}

/** The map object a placement makes. */
export function placedProp(p: PropPlacement): ObjectLayerData {
  return { ...objectLayerFrom(p.prop, p.at), template: p.template, scale: p.scale, rotation: p.rotation, ...(p.flip ? { flip: true } : {}) }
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
  zoom: number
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
  pickTool(id: string, opts?: object): void
  isActive(toolId: string): boolean
  generate: MapGenerateHost
  trim: TrimHost
  /** Whether a layer's tile (its own column and row) is loaded: a map held a chunk at a time has only some of it loaded; what isn't is left alone. */
  holdsTile(layer: string, column: number, row: number): boolean
  /** Keeps a layer's chunks (its own `"<column>,<row>"` keys) loaded under `name`, loading those that aren't, until `releaseChunks(name)`. */
  holdChunks(layer: string, keys: readonly string[], name: string): Promise<void>
  releaseChunks(name: string): void
}

/** What a studio gives the tools that run map recipes on its map (its template, or a world's instance). */
export interface MapGenerateHost {
  /** The latest map, for work that finishes between renders. */
  current(): MapData
  /**
   * Runs a graph into the stored map a batch of chunks at a time (into the complete map `into` gives), shown with what
   * goes with the cells it replaces until applied (one undo step) or dropped (taken back).
   */
  apply(apply: Omit<GraphApply, 'target' | 'into'>): Promise<void>
  /** Applies what was proposed; nothing when nothing is, or its check of what goes hasn't come back. */
  applyProposed(): void
  /** The complete map (map layer) a result goes into; undefined, the map's only one. */
  into(): string | undefined
  /** Opens the full generator, on `graph` when given; what it makes comes back to a tool that places it. */
  openGenerator(graph?: MapGraph): void
}

/**
 * A tool working on a map. Shared tools (`domain` {@link SHARED_MAP_TOOLS}) take the shared context and are listed by
 * both studios; a studio's own tools take its context. The hooks below are asked of every tool by both studios, each
 * answering for itself (none by default).
 */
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
