declare module 'agent_map_gen' {
  import type { MapValue as GraphMapValue, ShapeCollection, ShapeItem } from '@shared/graphTypes'

  export type MapValue = GraphMapValue;

  export function generateDungeon(options?: {
    kind?: string;
    seed?: string | number;
    width?: number;
    height?: number;
    config?: Record<string, unknown>;
    customDefs?: Record<string, unknown>;
    loading?: any;
  }): Promise<MapValue>;

  export function generateMap(options?: {
    shaper?: string;
    seed?: string | number;
    width?: number;
    height?: number;
    config?: Record<string, unknown>;
    origin?: { x: number; y: number };
    context?: Record<string, unknown>;
    loading?: any;
  }): Promise<MapValue>;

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

  export function discoverAnchors(layers: MapValue, options?: { name?: string }): {
    areas: Record<string, { id: string; name: string; type: string; tags: string[]; bounds: { minX: number; minY: number; width: number; height: number } }>;
    places: Record<string, { id: string; name: string; role: string; x: number; y: number; areaId: string | null }>;
    transitions: Record<string, unknown>;
  };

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
  export function shapesOfMask(on: Uint8Array, width: number, height: number, idPrefix?: string): ShapeCollection;

  export function resolveMaterialTiles(
    map: MapValue,
    options: {
      /** Tile code → Wang terrain name. */
      terrainOf: Record<number, string>;
      /** Tile codes that block movement. */
      blocking: readonly number[];
      firstGid?: number;
      wangData?: unknown;
      xml?: string | null;
    }
  ): { groundTiles: number[]; collisionTiles: number[]; width: number; height: number };

  export const CLIMATE_FIELDS: ShaperFieldDef[];
  export const CLIMATE_DEFAULTS: Record<string, number | boolean>;
  export function computeClimate(input: {
    width: number;
    height: number;
    seed: number;
    land: Float32Array;
    heightField?: Float32Array;
    water?: Float32Array;
    config?: Record<string, unknown>;
  }): { temperature?: Float32Array; moisture?: Float32Array };

  export function normalizedField(values: Float32Array | null | undefined, size: number): Float32Array;
  export function carvePaths(options: {
    width: number;
    height: number;
    seed?: number;
    cost?: Float32Array | null;
    sources?: Float32Array | null;
    sinks?: Float32Array | null;
    points?: readonly { x: number; y: number }[];
    count?: number;
    spacing?: number;
    /** Paths start at the highest of these first (default: the highest cost). */
    prefer?: Float32Array | null;
    costWeight?: number;
    uphill?: number;
    wander?: number;
    diagonal?: boolean;
    merge?: number;
    channel?: number;
    variation?: number;
    bank?: number;
    depthAt?: (t: number) => number;
  }): { mask: Float32Array; depth: Float32Array; paths: number[][] };
  export function fillBasins(options: {
    width: number;
    height: number;
    values: Float32Array | null | undefined;
    mode?: 'depressions' | 'below';
    level?: number;
    seeds?: Float32Array | null;
    minArea?: number;
    softness?: number;
  }): { mask: Float32Array; depth: Float32Array };

  export const DEFAULT_PALETTE: Record<string, unknown>;
}

declare module 'agent_map_gen/terrainWangData.js' {
  export const WANG_TERRAIN_DATA: {
    colors: string[];
    byCorners: Record<string, number[]>;
    solid: Record<string, number[]>;
  };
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
  export function regionsOf(mask: Uint8Array, width: number, height: number): number[][];
  export function edgeRings(
    grid: { mask: Uint8Array; width: number; height: number },
    rings: number,
    interior: number
  ): Uint8Array;
  export function fillEnclosed(grid: { mask: Uint8Array; width: number; height: number }): void;
}
