import type { ChunkedMapRead } from '../../maps/chunkFiles'
import { BY_CHUNK, cellsKey, chunkKey, hashOf, templateHashes } from '../../worlds/mapTemplate'
import { isNode, type Node } from './pieceLists'
import { storedLayersIn } from '../../maps/flatMap'
import { groundLayerId } from './releasedMaps'

const nodes = (v: unknown): Node[] => (Array.isArray(v) ? v.filter(isNode) : [])

/**
 * What a world's copy was made from, recorded as a flat map (`old`: a hash of each of its fields, layers, triggers and
 * spawners), as the baseline of the copy as it is now (`read`). What the world left as the template had it (its old hash
 * still matches what was stored, `flat` with the world's own `triggers`) is recorded as it is now; what it changed keeps
 * its old hash, which nothing matches, so it stays the world's. Everything standing on the flat map is one map layer now:
 * a change to one of its objects or drawn places keeps them all.
 */
export function releasedBaseline(old: Record<string, string>, flat: Node, triggers: unknown, read: ChunkedMapRead): Record<string, string> {
  const fresh = templateHashes(read)
  const ground = groundLayerId(read.outline.id)
  const left = (key: string, value: unknown): boolean => old[key] !== undefined && old[key] === hashOf(value)
  const out: Record<string, string> = { [BY_CHUNK]: '1' }
  const keep = (key: string, untouched: boolean, was = '') => {
    out[key] = untouched ? fresh[key] : was
  }

  for (const field of Object.keys(read.outline)) if (field !== 'layers') keep(field, left(field, flat[field]), old[field])
  const things = left('layers', flat.layers) && left('shapes', flat.shapes)
  const listed = (field: string, list: unknown): boolean => {
    let same = true
    const has = new Set<string>()
    for (const item of nodes(list)) {
      const was = `${field}/${String(item.id)}`
      has.add(was)
      const untouched = left(was, item)
      same &&= untouched
      // One the world added has no baseline: nothing of the template's is behind it.
      if (old[was] !== undefined) keep(`${field}/${ground}/${String(item.id)}`, untouched, old[was])
    }
    // One the world took away stays recorded, so the template doesn't bring it back.
    for (const [key, hash] of Object.entries(old)) {
      if (!key.startsWith(field + '/') || has.has(key)) continue
      out[`${field}/${ground}/${key.slice(field.length + 1)}`] = hash
      same = false
    }
    return same
  }
  const triggersLeft = listed('triggers', triggers)
  const spawnersLeft = listed('spawners', flat.spawners)
  keep('layers/' + ground, things)
  keep('layers', things && triggersLeft && spawnersLeft && left('size', flat.size))
  keep('area/' + ground, left('size', flat.size))
  keep('made/' + ground, true)

  const cells = left('subdivision', flat.subdivision)
  const cellsAre = cellsKey(ground)
  if (fresh[cellsAre] !== undefined) keep(cellsAre, cells)
  const chunksOf = (layer: string, untouched: boolean) => {
    for (const chunk of read.layers[layer]?.chunks ?? []) keep(chunkKey(layer, chunk), untouched)
  }
  chunksOf(ground, cells)
  for (const top of nodes(flat.layers)) {
    const untouched = left('layers/' + String(top.id), top)
    for (const layer of storedLayersIn([top])) chunksOf(String(layer.id), untouched)
  }
  return out
}
