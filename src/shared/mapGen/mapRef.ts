import type { WorldMapUse } from '../maps'

/** Where a stored map is: a Blueprint, one map in a World, or the map a World's player stands on in Play. */
export type StoredMapRef = { kind: 'blueprint'; map: string } | { kind: 'world'; world: string; map: string } | { kind: 'active'; world: string }

/**
 * Any map a graph can reference: a stored map, or (with `inside`) one map inside it: a complete map it holds, at any
 * depth, by its layer id.
 */
export type MapRef = StoredMapRef & { inside?: string }

/** Marks the map inside a stored map in a written reference. */
const INSIDE = '#'

function writeStored(ref: StoredMapRef): string {
  if (ref.kind === 'blueprint') return `blueprint|${ref.map}`
  if (ref.kind === 'world') return `world|${ref.world}|${ref.map}`
  return `active|${ref.world}`
}

export function writeMapRef(ref: MapRef): string {
  return ref.inside ? `${writeStored(ref)}${INSIDE}${ref.inside}` : writeStored(ref)
}

function readStored(value: string): StoredMapRef | null {
  const [kind = '', a = '', b = ''] = value.split('|')
  if (kind === 'blueprint' && a) return { kind, map: a }
  if (kind === 'world' && a && b) return { kind, world: a, map: b }
  if (kind === 'active' && a) return { kind, world: a }
  return null
}

export function readMapRef(value: string): MapRef | null {
  const at = value.indexOf(INSIDE)
  const stored = readStored(at < 0 ? value : value.slice(0, at))
  if (!stored) return null
  const inside = at < 0 ? '' : value.slice(at + 1)
  return inside ? { ...stored, inside } : stored
}

/** The stored map a reference is in (without the map inside it it names). */
export function storedRef(ref: MapRef): StoredMapRef {
  const { inside: _inside, ...stored } = ref
  return stored
}

/** The map a World's player stands on (Play View's map), else null. */
export const activeUse = (world: { player: string | null }, uses: readonly WorldMapUse[]) =>
  world.player ? (uses.find((u) => u.stand[world.player!]) ?? null) : null

const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0

/** A map reference sent from outside (a request), checked field by field: throws unless it names a map as a reference does. */
export function checkedMapRef(raw: unknown): MapRef {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const inside = r.inside === undefined ? {} : isText(r.inside) ? { inside: r.inside } : null
  if (inside && r.kind === 'blueprint' && isText(r.map)) return { kind: 'blueprint', map: r.map, ...inside }
  if (inside && r.kind === 'world' && isText(r.world) && isText(r.map)) return { kind: 'world', world: r.world, map: r.map, ...inside }
  if (inside && r.kind === 'active' && isText(r.world)) return { kind: 'active', world: r.world, ...inside }
  throw new Error('That is not a map reference.')
}
