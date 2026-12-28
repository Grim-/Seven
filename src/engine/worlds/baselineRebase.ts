import { childLayers, type MapLayer } from '@shared/maps'
import type { ChunkedMapRead } from '../maps/chunkFiles'
import { BY_CHUNK, chunkKey, hashOf, templateHashes } from './mapTemplate'

type Node = Record<string, unknown>

const isNode = (v: unknown): v is Node => Boolean(v) && typeof v === 'object' && !Array.isArray(v)

/**
 * A map as a World copy's baseline hashes it before and after a change in how it is kept (a made map kept by chunk, not
 * whole in its outline), and the map as kept after.
 */
export interface KeptHashes {
  before: Record<string, string>
  after: Record<string, string>
  read: ChunkedMapRead
}

/** A map's hashes before and after a change in how it is kept: read as it was kept (`before`) and as it is now (`after`). */
export const keptHashes = (before: ChunkedMapRead, after: ChunkedMapRead): KeptHashes => ({ before: templateHashes(before), after: templateHashes(after), read: after })

/** A map whose keeping did not change: hashed as it is, the same before and after. */
export function keptAsIs(read: ChunkedMapRead): KeptHashes {
  const hashes = templateHashes(read)
  return { before: hashes, after: hashes, read }
}

/** The ids of the layers in a top layer (itself and every layer inside it). */
function idsIn(layer: MapLayer, into = new Set<string>()): Set<string> {
  into.add(layer.id)
  for (const kid of childLayers(layer) ?? []) idsIn(kid, into)
  return into
}

/**
 * A World copy's baseline (chunk by chunk) once what its maps' generators made is kept by chunk: each hash that said the copy (or its Blueprint) was
 * as the baseline had it says so again of the same thing as now kept. A chunk a made map reaches is hashed with the
 * made map's cells there, when the baseline says whose made map it had (its top layer was the copy's or the
 * Blueprint's) and whose chunk; else its hash stays, which nothing now matches: it stays the copy's own.
 */
export function rebasedBaseline(old: Record<string, string>, sources: readonly KeptHashes[], made: ReadonlySet<string>): Record<string, string> {
  const out: Record<string, string> = { ...old }
  const sourceOf = (key: string): KeptHashes | null => (old[key] === undefined ? null : (sources.find((s) => s.before[key] === old[key]) ?? null))
  for (const key of Object.keys(old)) {
    if (key === BY_CHUNK || key.startsWith('chunk/')) continue
    const s = sourceOf(key)
    if (s && s.after[key] !== undefined) out[key] = s.after[key]
  }
  const reference = sources[0]?.read.outline.layers ?? []
  for (const top of reference) {
    const madeFrom = sourceOf('layers/' + top.id)
    for (const id of idsIn(top)) {
      if (!made.has(id)) continue
      const keys = new Set(sources.flatMap((s) => s.read.layers[id]?.chunks ?? []))
      for (const key of keys) {
        const at = chunkKey(id, key)
        // The chunk's other parts as the baseline had them: none when it had no such chunk.
        const partFrom = old[at] === undefined ? 'none' : sourceOf(at)
        if (!madeFrom || !partFrom) continue
        const part = partFrom === 'none' ? {} : (partFrom.read.part(id, key) as Node)
        const { made: _drop, ...rest } = isNode(part) ? part : {}
        const madePart = (madeFrom.read.part(id, key) as Node | undefined)?.made
        const next = madePart === undefined ? rest : { ...rest, made: madePart }
        if (Object.keys(next).length) out[at] = hashOf(next)
      }
    }
  }
  return out
}

