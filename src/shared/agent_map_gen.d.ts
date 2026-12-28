declare module 'agent_map_gen' {
  import type { MapValue as GraphMapValue, ShapeCollection, ShapeItem } from '@shared/graphTypes'

  export type MapValue = GraphMapValue;

  /** A map laid out once: the Map over any area of it, drawn from what was laid out. */
  export interface MapPlan {
    over(area: { column: number; row: number; columns: number; rows: number }): MapValue;
  }

  /** Plans a dungeon: rooms and corridors laid out once, holding only its floor cells; shapes come numbered over all of the map. */
  export function planDungeon(options?: {
    kind?: string;
    seed?: string | number;
    width?: number;
    height?: number;
    config?: Record<string, unknown>;
    customDefs?: Record<string, unknown>;
    loading?: any;
  }): Promise<MapPlan>;

  /** Plans the land of a map with a shaper, a chunk at a time over `grid`. */
  export function planMap(options: {
    shaper?: string;
    seed?: string | number;
    width?: number;
    height?: number;
    config?: Record<string, unknown>;
    context?: Record<string, unknown>;
    grid: ChunkGrid;
    loading?: any;
  }): Promise<MapPlan>;

  export interface OverworldTerrainMapping {
    ocean: string;
    shallows: string;
    beach: string;
    river: string;
    riverBank: string;
    riverEdge: string;
    ground: string;
    path: string;
    foothills: string;
    highlands: string;
    peaks: string;
  }

  export interface DungeonTerrainMapping {
    floor: string;
    wall: string;
  }

  export const WANG_TERRAIN_COLORS: string[];
  export const DEFAULT_OVERWORLD_TERRAIN_MAPPING: OverworldTerrainMapping;
  export const DEFAULT_DUNGEON_TERRAIN_MAPPING: DungeonTerrainMapping;
  export function hasWangPairing(colorA: string, colorB: string): boolean;

  export function generateTerrainStamp(options?: {
    shape?: 'blob' | 'circular' | 'cross' | 'rectangle' | string;
    width?: number;
    height?: number;
    seed?: string | number;
    roughness?: number;
    scale?: number;
  }): MapValue;

  export function resolveDungeonTiles(
    layers: MapValue,
    options?: {
      firstGid?: number;
      wallGid?: number;
      floorGid?: number;
      terrainMapping?: Partial<DungeonTerrainMapping> | null;
    }
  ): {
    groundTiles: number[];
    collisionTiles: number[];
    width: number;
    height: number;
  };

  export function resolveOverworldTiles(
    layers: MapValue,
    options?: {
      firstGid?: number;
      terrainMapping?: Partial<OverworldTerrainMapping> | null;
    }
  ): {
    groundTiles: number[];
    collisionTiles: number[];
    width: number;
    height: number;
  };

  export interface ShaperFieldDef {
    id: string;
    group: string;
    label: string;
    common?: boolean;
    kind?: 'toggle' | 'weights';
    items?: { id: string; label: string }[];
    step?: number;
    min?: number;
    max?: number;
    description?: string;
  }

  export interface ShaperKindInfo {
    id: string;
    label: string;
    description: string;
    fields: ShaperFieldDef[];
    defaultConfig: Record<string, unknown>;
  }

  export interface DungeonKindInfo {
    id: string;
    label: string;
    description: string;
    roomAmount: [number, number];
    sideRoomCount: [number, number];
    corridorWidth: number;
    corridorStyles: string[];
  }

  export interface CorridorStyleWeight {
    style: string;
    weight: number;
  }

  export interface AutomataPassSpec {
    automata: string;
    iterations: number;
    order: number;
  }

  export interface DungeonDef {
    id: string;
    label: string;
    description: string;
    mapmargin: number;
    corridoorwidth: number;
    smoothcorridoorcorners: boolean;
    roomsize: [number, number];
    minroompadding: number;
    roomamount: [number, number];
    sideroomcount: [number, number];
    allowhiddensidepaths: boolean;
    hiddensidepathchance: number;
    sidepathlength: [number, number];
    meanderingchance: number;
    allowbranchingsidepaths: boolean;
    branchingchance: number;
    corridorstyles: CorridorStyleWeight[];
    earlyautomata: AutomataPassSpec[];
    postgenautomata: AutomataPassSpec[];
    [key: string]: unknown;
  }

  export interface ParsedWangTileset {
    colors: string[];
    /** Each terrain's picture tile (the wangcolor's `tile`), -1 for none. */
    icons: number[];
    index: Record<string, number>;
    byCorners: Map<string, number[]>;
    solid: Map<number, number[]>;
  }

  export const BUILTIN_DUNGEONS: Record<string, DungeonDef>;
  export const BUILTIN_CORRIDOR_STYLES: Record<string, { label: string; workerclass: string; [key: string]: unknown }>;
  export const BUILTIN_AUTOMATA: Record<string, { label: string; workerclass: string; [key: string]: unknown }>;
  export const BUILTIN_ROOM_TYPES: Record<string, { label: string; roomtype: string; [key: string]: unknown }>;

  export function listShaperKinds(): ShaperKindInfo[];
  export function listDungeonKinds(): DungeonKindInfo[];
  export function parseWangTileset(xml: string): ParsedWangTileset | null;

  export function pickRoomAtCanvas(
    canvas: HTMLCanvasElement,
    layers: MapValue,
    clientX: number,
    clientY: number,
    tileSize?: number | null
  ): ShapeItem | null;

  /** What `discoverAnchors` and its parts give: areas, places and the ways between them. */
  export interface MapAnchors {
    areas: Record<string, { id: string; name: string; type: string; tags: string[]; bounds: { minX: number; minY: number; width: number; height: number } }>;
    places: Record<string, { id: string; name: string; role: string; x: number; y: number; areaId: string | null }>;
    transitions: Record<string, unknown>;
  }
  export function discoverAnchors(layers: MapValue, options?: { name?: string }): MapAnchors;
  export function dungeonAnchorsFrom(shapes: { items: ShapeItem[]; links?: { a: string; b: string; length?: number }[] } | null, width: number, height: number, origin?: string, options?: { name?: string }): MapAnchors;
  /** An overworld's inland cells and first river cell (a cell of the map, row by row; -1 none). */
  export interface OverworldTally {
    landCount: number;
    sumLandX: number;
    sumLandY: number;
    river: number;
  }
  export function newOverworldTally(): OverworldTally;
  export const OVERWORLD_RING_REACH: number;
  export function tallyOverworld(layers: MapValue, tally: OverworldTally, part?: { origin?: { x: number; y: number }; width?: number; core?: { x: number; y: number; width: number; height: number } }): OverworldTally;
  export function overworldAnchorsFrom(tally: OverworldTally, width: number, height: number, origin?: string, options?: { name?: string }): MapAnchors;

  export function renderMapToCanvas(
    canvas: HTMLCanvasElement,
    layers: MapValue,
    options?: {
      tileSize?: number | null;
      cellSize?: number;
      palette?: Record<string, unknown>;
      showRooms?: boolean;
      showCorridors?: boolean;
      showLabels?: boolean;
    }
  ): void;

  export const BAND_BEACH: number;
  export const BAND_SHALLOWS: number;
  export const COAST_CLASS: Record<'sea' | 'shallows' | 'beach' | 'land', number>;
  export function createMap(init: {
    width: number;
    height: number;
    seed?: number;
    channels?: Record<string, Float32Array>;
    primary?: string | null;
    categories?: Record<string, Int32Array>;
    collections?: Record<string, ShapeCollection>;
    primaryCollection?: string | null;
    attachments?: Record<string, unknown>;
  }): MapValue;
  export function cloneMap(src: MapValue): MapValue;
  export function isLandBand(v: number): boolean;
  export function isDungeonMap(map: MapValue): boolean;
  export function primaryMaskField(map: MapValue): string | null;
  export function binaryOf(values: Float32Array): Uint8Array;
  export function countOn(values: Float32Array): number;
  export function fieldFromBinary(bin: Uint8Array): Float32Array;
  export function blurField(values: Float32Array, width: number, height: number, radius: number): Float32Array;
  export function morphField(values: Float32Array, width: number, height: number, radius: number, grow: boolean): Float32Array;
  export function coastBands(binaryLand: Uint8Array, width: number, height: number, rings?: number): Uint8Array;
  export function coastClassOf(v: number): number;
  export function setBands(map: MapValue, raw: ArrayLike<number>): MapValue;
  export function setLand(map: MapValue, binaryLand: Uint8Array, rings?: number): MapValue;
  export function bandsOf(map: MapValue): ArrayLike<number>;
  export function landRatio(map: MapValue): number;
  export function primaryShapes(map: MapValue): ShapeCollection | null;
  export function shapeById(map: MapValue, id: string): ShapeItem | null;

  /** How many cells past an area drawing its tiles reads: a map given that far past the area draws it as the whole map would. */
  export const TILE_READ_REACH: number;

  export function resolveMaterialTiles(
    map: MapValue,
    options: {
      /** Tile code → Wang terrain name. */
      terrainOf: Record<number, string>;
      /** Tile codes that block movement. */
      blocking: readonly number[];
      firstGid?: number;
      /** The tileset's blend table (`blendTable` of its picture's blend data). */
      wangData: { colors: string[]; byCorners: Record<string, number[]>; solid: Record<string, number[]> };
      /** Draw a go-between terrain where two terrains meet that the table can't blend (default true). */
      goBetween?: boolean;
      /**
       * Only these tiles (clipped to the map): the map past them is read as far as their blends reach, and each comes out
       * as it does over the whole map. The result is the area's size, row by row. Left out, the whole map.
       */
      area?: { x: number; y: number; width: number; height: number };
      /** The map is part of a bigger one, its top-left cell at (x, y) in it: tiles are picked as over the whole map. */
      origin?: { x: number; y: number };
    }
  ): {
    groundTiles: number[];
    collisionTiles: number[];
    width: number;
    height: number;
    /** Tiles where two terrains still meet with no blend art: no go-between exists, or go-between is off. */
    unblended: { x: number; y: number; a: string; b: string }[];
  };

  export const CLIMATE_FIELDS: ShaperFieldDef[];
  export const CLIMATE_DEFAULTS: Record<string, number | boolean>;
  export function landPeak(height: Float32Array | null | undefined, land: Float32Array): number;
  export function climateReach(config?: Record<string, unknown>): number;
  export function climateOver(input: {
    width: number;
    height: number;
    area: { column: number; row: number; columns: number; rows: number };
    around: { column: number; row: number; columns: number; rows: number };
    seed: number;
    land: Float32Array;
    heightField?: Float32Array;
    peak: number;
    dist: Float32Array;
    config?: Record<string, unknown>;
  }): { temperature?: Float32Array; moisture?: Float32Array };

  /** A number in [0, 1) from a seed, what it is for, and a tick. */
  export function randomFloat(seed: number, purpose: string, tick?: number, n?: number): number;
  export function pathNoise(seed: number, x: number, y: number): number;
  export const PATH_STEPS: readonly (readonly [number, number, number])[];
  export function stampPaths(options: {
    paths: readonly (readonly number[])[];
    width: number;
    height: number;
    area: { column: number; row: number; columns: number; rows: number };
    seed?: number;
    channel?: number;
    variation?: number;
    bank?: number;
    depthAt?: (t: number) => number;
  }): { mask: Float32Array; depth: Float32Array };
  type ChunkArea = { column: number; row: number; columns: number; rows: number };
  /** All of a grid, as an area. */
  export function wholeArea(width: number, height: number): ChunkArea;
  /** An area grown by `by` cells on every side, kept to a grid; an endless `by` gives all of it. */
  export function grownArea(area: ChunkArea, by: number, width: number, height: number): ChunkArea;
  /** Values laid over area `from` cut to area `to` (inside `from`). */
  export function cutField<T extends Float32Array | Int32Array | Uint8Array>(values: T, from: ChunkArea, to: ChunkArea): T;
  /** A grid cut into square chunks (those on the right and bottom edges kept to the grid). */
  export class ChunkGrid {
    constructor(width: number, height: number, size: number);
    readonly width: number;
    readonly height: number;
    readonly size: number;
    static key(area: ChunkArea): string;
    inside(column: number, row: number): boolean;
    at(column: number, row: number): ChunkArea;
    all(): ChunkArea[];
    over(area: ChunkArea): ChunkArea[];
  }
  /** One chunk's cells labelled by connected piece (side by side) where `inside` holds: 0 outside, 1… per piece in scan order. */
  export function labelPieces(values: ArrayLike<number>, width: number, height: number, inside: (v: number) => boolean): { labels: Int32Array; count: number };
  /** Every connected piece of the cells where a test holds across all of a map, gathered a chunk at a time. */
  export class Pieces {
    constructor(width: number, height: number);
    readonly width: number;
    readonly height: number;
    pieceOf(chunk: ChunkArea, label: number): number;
    local(chunk: ChunkArea, label: number): number;
    root(id: number): number;
    size(piece: number): number;
    first(piece: number): number;
    touchesEdge(piece: number): boolean;
    all(): number[];
    largest(): number;
    add(chunk: ChunkArea, labels: Int32Array, count: number): void;
  }
  export function piecesOver(grid: ChunkGrid, valuesOf: (chunk: ChunkArea) => ArrayLike<number>, inside: (v: number) => boolean): Pieces;
  export function eachPieceOver(grid: ChunkGrid, area: ChunkArea, valuesOf: (chunk: ChunkArea) => ArrayLike<number>, inside: (v: number) => boolean, pieces: Pieces, at: (i: number, piece: number) => void): void;
  /** Binary min-heap of cell indices keyed by a cost. */
  export class CellHeap {
    readonly size: number
    push(i: number, k: number): void
    pop(): { i: number; k: number }
  }

  export const DEFAULT_PALETTE: Record<string, unknown>;
}

declare module 'agent_map_gen/Noise.js' {
  export function noiseAt(seed: number, x: number, y: number, scale?: number): number;
  export function octavesNoise(
    seed: number,
    x: number,
    y: number,
    octaves: number,
    scale: number,
    roughness?: number
  ): number;
}

declare module 'agent_map_gen/LandShape.js' {
  export const LAND: number;
  export const VOID: number;
  export const BARRIER: number;
  export function edgeRings(
    grid: { mask: Uint8Array; width: number; height: number },
    rings: number,
    interior: number
  ): Uint8Array;
}
