import { InteractionPoint } from './components/InteractionPoint'
import { formHas, type Point } from '../shapes'
import type { MapData } from '../maps'
import type { TerrainDomain } from './mapTerrain'

export interface MapCell {
  id: string
  site: Point
  domain: TerrainDomain
  outline: Point[]
  holes: Point[][]
}

export interface MapSubdivision {
  version: number
  parameters: { spacing: number; width: number; height: number }
  cells: MapCell[]
}

/** A placed object owns its collision even before any doors are configured. */
export interface PlaceEntrance {
  object: string
  unwalkable: boolean
  doors: PlaceDoor[]
}

export interface PlaceDoor {
  id: string
  label: string
  approach: Point & { type: typeof InteractionPoint.type; action: string }
  destination: string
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

export function readSubdivision(raw: unknown): MapSubdivision | undefined {
  if (raw === undefined) return
  const grid = raw as MapSubdivision
  if (grid?.version !== 1 || !Array.isArray(grid.cells) || !grid.cells.length) throw new Error('Invalid map subdivision or unsupported version.')
  requireRecord(grid.parameters, 'subdivision parameters')
  const { spacing, width, height } = grid.parameters
  if (!Number.isSafeInteger(spacing) || spacing < 1 || !Number.isFinite(width) || width <= 0 ||
      !Number.isFinite(height) || height <= 0) throw new Error('Invalid subdivision dimensions or spacing.')
  const ids = new Set<string>()
  for (const cell of grid.cells) {
    requireId(cell?.id, 'Cell')
    if (ids.has(cell.id)) throw new Error('Duplicate cell ' + cell.id)
    ids.add(cell.id)
    requirePoint(cell.site, cell.id)
    if (!['land', 'water'].includes(cell.domain) || !Array.isArray(cell.holes)) throw new Error('Invalid cell ' + cell.id)
    for (const ring of [cell.outline, ...cell.holes]) {
      if (!Array.isArray(ring) || ring.length < 3) throw new Error('Invalid boundary for cell ' + cell.id)
      for (const p of ring) requirePoint(p, cell.id)
    }
  }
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
    if (typeof entry.unwalkable !== 'boolean' || !Array.isArray(entry.doors)) {
      throw new Error('Invalid collision or door list for ' + place)
    }
    const ids = new Set<string>()
    for (const door of entry.doors) {
      requireId(door?.id, 'Entrance for ' + place)
      requireId(door.label, 'Entrance name for ' + place)
      if (ids.has(door.id)) throw new Error('Duplicate entrance on ' + place)
      ids.add(door.id)
      requireId(door.destination, 'Destination for ' + door.label)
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

const cellIndexes = new WeakMap<MapSubdivision, Map<number, Map<number, MapCell[]>>>()

function cellIndex(grid: MapSubdivision) {
  const cached = cellIndexes.get(grid)
  if (cached) return cached
  const rows = new Map<number, Map<number, MapCell[]>>()
  const spacing = grid.parameters.spacing
  for (const cell of grid.cells) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const p of cell.outline) {
      x0 = Math.min(x0, p.x)
      y0 = Math.min(y0, p.y)
      x1 = Math.max(x1, p.x)
      y1 = Math.max(y1, p.y)
    }
    for (let y = Math.floor(y0 / spacing); y <= Math.floor(y1 / spacing); y++) {
      let row = rows.get(y)
      if (!row) rows.set(y, row = new Map())
      for (let x = Math.floor(x0 / spacing); x <= Math.floor(x1 / spacing); x++) {
        const list = row.get(x) ?? []
        list.push(cell)
        row.set(x, list)
      }
    }
  }
  cellIndexes.set(grid, rows)
  return rows
}

function onEdge(points: Point[], p: Point): boolean {
  return points.some((a, i) => {
    const b = points[(i + 1) % points.length]
    if ((p.x - a.x) * (p.x - b.x) > 0 || (p.y - a.y) * (p.y - b.y) > 0) return false
    return Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) <=
      Number.EPSILON * Math.max(1, Math.abs(p.x), Math.abs(p.y)) * (Math.abs(b.x - a.x) + Math.abs(b.y - a.y))
  })
}

/** Shared boundaries belong to the lexicographically smallest touching cell ID. */
export function cellAt(map: MapData, point: Point): MapCell | null {
  const grid = map.subdivision
  if (!grid) return null
  const spacing = grid.parameters.spacing
  const candidates = cellIndex(grid).get(Math.floor(point.y / spacing))?.get(Math.floor(point.x / spacing))
  const contains = (points: Point[]) => formHas({ kind: 'outline', points }, point)
  let hit: MapCell | null = null
  for (const cell of candidates ?? []) {
    if (hit && hit.id < cell.id) continue
    if (onEdge(cell.outline, point) || cell.holes.some(h => onEdge(h, point)) ||
        (contains(cell.outline) && !cell.holes.some(contains))) hit = cell
  }
  return hit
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


/** Split a map segment at the boundaries it crosses, including holes and narrow fragments. */
export function cellIntervals(map: MapData, a: Point, b: Point): Point[] {
  const grid = map.subdivision
  if (!grid) return []
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length2 = dx * dx + dy * dy
  if (!length2) return [a]
  const buckets = cellIndex(grid)
  const spacing = grid.parameters.spacing
  const candidates = new Set<MapCell>()
  const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / spacing)
  for (let i = 0; i < steps; i++) {
    const x = Math.floor((a.x + dx * i / steps) / spacing)
    const y = Math.floor((a.y + dy * i / steps) / spacing)
    for (let r = y - 1; r <= y + 1; r++) {
      const row = buckets.get(r)
      for (let c = x - 1; c <= x + 1; c++) {
        for (const cell of row?.get(c) ?? []) candidates.add(cell)
      }
    }
  }
  const cuts = new Set([0, 1])
  for (const cell of candidates) {
    for (const ring of [cell.outline, ...cell.holes]) {
      for (let i = 0; i < ring.length; i++) {
        const p = ring[i]
        const q = ring[(i + 1) % ring.length]
        const u = q.x - p.x
        const v = q.y - p.y
        const x = p.x - a.x
        const y = p.y - a.y
        const det = dx * v - dy * u
        const cross = x * dy - y * dx
        if (!det) {
          if (!cross) {
            const t = (x * dx + y * dy) / length2
            if (t > 0 && t < 1) cuts.add(t)
          }
          continue
        }
        const t = (x * v - y * u) / det
        const s = cross / det
        if (t > 0 && t < 1 && s >= 0 && s <= 1) cuts.add(t)
      }
    }
  }
  return [...cuts].sort((x, y) => x - y).map(t => ({ x: a.x + dx * t, y: a.y + dy * t }))
}
