import { InteractionPoint } from './components/InteractionPoint'
import type { Point } from '../shapes'
import type { TerrainDomain } from './mapTerrain'
import { chunkArea } from './cells/chunks'

/** How far a corner may sit past its chunk's edge and still be on it. */
const ON_CHUNK_LINE = 1e-6

export interface MapCell {
  id: string
  site: Point
  domain: TerrainDomain
  outline: Point[]
  holes: Point[][]
}

/** The version of the cells a map keeps today. */
export const SUBDIVISION_VERSION = 3

/** A cell as kept: its rings (outline first, then holes) as indexes into its chunk's corners. */
export interface StoredCell {
  id: string
  domain: TerrainDomain
  /** Its site, x then y. */
  site: [number, number]
  rings: number[][]
}

/** One chunk's cells as kept: every corner once (cells sharing a corner share it), and the cells. */
export interface CellChunk {
  /** x, y, x, y… */
  corners: number[]
  cells: StoredCell[]
}

export interface MapSubdivision {
  version: typeof SUBDIVISION_VERSION
  /** The smallest cell size, and the chunks' size, in map pixels. */
  parameters: { spacing: number; chunkWidth: number; chunkHeight: number }
  /** The cells by the chunk (`"<column>,<row>"`) each lies wholly inside; no cell crosses a chunk line. */
  chunks: Record<string, CellChunk>
}

/** A placed object owns its collision even before any doors are configured. */
export interface PlaceEntrance {
  object: string
  /** The entrance object's collision type ('' to walk over it), whatever its own states say. */
  collision: string
  doors: PlaceDoor[]
}

export interface PlaceDoor {
  id: string
  label: string
  approach: Point & { type: typeof InteractionPoint.type; action: string }
  /** The map it leads to, the map layer there and the point arrived at in it. */
  destination: string
  destinationLayer: string
  arrival: Point
  /** Exterior return offset relative to the same centre as the approach. */
  returnOffset: Point
}

export function enterLabel(place: string, door: PlaceDoor, destination: string): string {
  return 'Enter ' + place + ' · ' + door.label + ' → ' + destination + ' (' + door.arrival.x + ', ' + door.arrival.y + ')'
}

export function requireId(value: unknown, label: string): asserts value is string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(label + ' requires an ID.')
}

export function requirePoint(point: Point, label: string): void {
  if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y)) throw new Error('Invalid coordinates for ' + label)
}

function requireRecord(value: unknown, label: string): void {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid ' + label)
}

/** A map's cells read back; with `whole` false, only some of its chunks may be there (an edit's), so it may hold no cell. */
export function readSubdivision(raw: unknown, whole = true): MapSubdivision | undefined {
  if (raw === undefined) return
  const grid = raw as MapSubdivision
  if (grid?.version !== SUBDIVISION_VERSION) throw new Error('Invalid map subdivision or unsupported version.')
  requireRecord(grid.parameters, 'subdivision parameters')
  requireRecord(grid.chunks, 'cell chunks')
  const { spacing, chunkWidth, chunkHeight } = grid.parameters
  if (!Number.isSafeInteger(spacing) || spacing < 1) throw new Error('Invalid subdivision spacing.')
  if (!Number.isSafeInteger(chunkWidth) || chunkWidth < 1 || !Number.isSafeInteger(chunkHeight) || chunkHeight < 1) throw new Error('Invalid cell chunk size.')
  const ids = new Set<string>()
  let count = 0
  for (const [key, chunk] of Object.entries(grid.chunks)) {
    if (!chunk || typeof chunk !== 'object' || !Array.isArray(chunk.corners) || chunk.corners.length % 2 || !Array.isArray(chunk.cells)) throw new Error('Invalid cell chunk ' + key)
    const corners = chunk.corners.length / 2
    const box = chunkArea(grid.parameters, key)
    for (let i = 0; i < chunk.corners.length; i += 2) {
      const x = chunk.corners[i]
      const y = chunk.corners[i + 1]
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Invalid corner in cell chunk ' + key)
      if (x < box.x - ON_CHUNK_LINE || y < box.y - ON_CHUNK_LINE || x > box.x + grid.parameters.chunkWidth + ON_CHUNK_LINE || y > box.y + grid.parameters.chunkHeight + ON_CHUNK_LINE) {
        throw new Error('A cell of chunk ' + key + ' is not inside it')
      }
    }
    for (const cell of chunk.cells) {
      requireId(cell?.id, 'Cell')
      if (ids.has(cell.id)) throw new Error('Duplicate cell ' + cell.id)
      ids.add(cell.id)
      if (typeof cell.domain !== 'string' || !Array.isArray(cell.site) || !Number.isFinite(cell.site[0]) || !Number.isFinite(cell.site[1]) || !Array.isArray(cell.rings) || !cell.rings.length) {
        throw new Error('Invalid cell ' + cell.id)
      }
      for (const ring of cell.rings) {
        if (!Array.isArray(ring) || ring.length < 3 || ring.some((i) => !Number.isSafeInteger(i) || i < 0 || i >= corners)) throw new Error('Invalid boundary for cell ' + cell.id)
      }
      count++
    }
  }
  if (whole && !count) throw new Error('A map subdivision needs at least one cell.')
  return grid
}

export function readGeography(raw: { cellRegions?: unknown; entrances?: unknown }) {
  const owners = raw.cellRegions === undefined ? {} : raw.cellRegions as Record<string, string>
  const entrances = raw.entrances === undefined ? {} : raw.entrances as Record<string, PlaceEntrance>
  requireRecord(owners, 'cell assignments')
  requireRecord(entrances, 'Place entrances')
  for (const [id, region] of Object.entries(owners)) {
    requireId(id, 'Cell')
    requireId(region, 'Region for cell ' + id)
  }
  for (const [place, entry] of Object.entries(entrances)) {
    requireId(place, 'Place')
    requireId(entry?.object, 'Entrance for ' + place)
    if (typeof entry.collision !== 'string' || !Array.isArray(entry.doors)) {
      throw new Error('Invalid collision or door list for ' + place)
    }
    const ids = new Set<string>()
    for (const door of entry.doors) {
      requireId(door?.id, 'Entrance for ' + place)
      requireId(door.label, 'Entrance name for ' + place)
      if (ids.has(door.id)) throw new Error('Duplicate entrance on ' + place)
      ids.add(door.id)
      requireId(door.destination, 'Destination for ' + door.label)
      requireId(door.destinationLayer, 'Destination map layer for ' + door.label)
      requirePoint(door.approach, door.label)
      if (door.approach.type !== InteractionPoint.type || door.approach.action !== door.id) {
        throw new Error('Missing interaction point for ' + door.label)
      }
      requirePoint(door.arrival, door.label)
      requirePoint(door.returnOffset, door.label)
    }
  }
  return { cellRegions: owners, entrances }
}

type Places = Record<string, Record<string, unknown>>

export function parentOf(places: Places, key: string): string | null {
  const value = places[key]?.Inside
  return typeof value === 'string' && value ? value : null
}

export function exteriorPlace(places: Places, key: string): string {
  const seen = new Set<string>()
  for (;;) {
    if (!Object.hasOwn(places, key)) throw new Error('Unknown Place ' + key)
    if (seen.has(key)) throw new Error('Recursive Place parent at ' + key)
    seen.add(key)
    const parent = parentOf(places, key)
    if (!parent) return key
    key = parent
  }
}


/** A new cell's id: its terrain group, then an id never used before. */
export function newCellId(domain: TerrainDomain): string {
  return `${domain || 'cell'}:${crypto.randomUUID()}`
}
