import type { WorldMapUse } from '../maps'

/** Any map a graph can reference: a Blueprint, one map in a World, or the map a World's player stands on in Play. */
export type MapRef = { kind: 'blueprint'; map: string } | { kind: 'world'; world: string; map: string } | { kind: 'active'; world: string }

export function writeMapRef(ref: MapRef): string {
  if (ref.kind === 'blueprint') return `blueprint|${ref.map}`
  if (ref.kind === 'world') return `world|${ref.world}|${ref.map}`
  return `active|${ref.world}`
}

export function readMapRef(value: string): MapRef | null {
  const [kind = '', a = '', b = ''] = value.split('|')
  if (kind === 'blueprint' && a) return { kind, map: a }
  if (kind === 'world' && a && b) return { kind, world: a, map: b }
  if (kind === 'active' && a) return { kind, world: a }
  return null
}

/** The map a World's player stands on (Play View's map), else null. */
export const activeUse = (world: { player: string | null }, uses: readonly WorldMapUse[]) =>
  world.player ? (uses.find((u) => u.stand[world.player!]) ?? null) : null
