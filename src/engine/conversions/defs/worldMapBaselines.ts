import path from 'node:path'
import { createHash } from 'node:crypto'
import { isVaultLocked } from '@shared/sealed'
import { collisionLayersIn } from '@shared/mapLayers'
import { eachLayer, streamedLayer, type ChunkedMapRead } from '../../maps/chunkFiles'
import { engineBakeBatch } from '../../maps/bakeBatch'
import { writeJson } from '@shared/jsonStream'
import type { ArchiveFileInput } from '../../portability/archive'
import { readBytes } from '../../util/fs'
import { BY_CHUNK, cellsKey, chunkKey, templateHashes, withoutCells } from '../../worlds/mapTemplate'
import { worlds } from '../../worlds/store'
import { registerConversion } from '../registry'

/** The world maps whose baseline still hashes whole layers, not each chunk on its own. */
function pending() {
  return worlds.list().flatMap(({ id }) => {
    const uses = worlds.outlineUses(id).filter((u) => u.templateHashes && !u.templateHashes[BY_CHUNK])
    return uses.length ? [{ id, maps: uses.map((u) => u.map) }] : []
  })
}

/** The ids of the layers kept by chunk in a layer (itself, or inside it). */
function storedIds(layer: unknown): string[] {
  const ids: string[] = []
  eachLayer([layer], (l) => {
    ids.push(String(l.id))
    return l
  })
  return ids
}

/** `hashOf` of a value, its JSON written into the hash a piece at a time (`StreamedJson` parts a chunk at a time). */
function streamedHash(value: unknown): string {
  const hash = createHash('sha256')
  writeJson(value ?? null, (text) => hash.update(text))
  return hash.digest('hex')
}

/**
 * The hashes a whole-layer baseline was made of: of all the map's layers together, of each top layer (as `itemHash`), and
 * of each complete map's cells, each written into its hash as `JSON.stringify` would write it, a chunk at a time
 * (`streamedLayer`): no layer is ever joined whole.
 */
function wholeLayerHashes(read: ChunkedMapRead): { layers: string; items: Map<string, string>; cells: Map<string, string> } {
  const all = createHash('sha256').update('[')
  const items = new Map<string, string>()
  const cells = new Map<string, string>()
  read.outline.layers.forEach((top, index) => {
    const item = streamedLayer(read, top.id, engineBakeBatch())
    if (!item) throw new Error(`Layer ${top.id} could not be read.`)
    if (index) all.update(',')
    writeJson(item, (text) => all.update(text))
    items.set(item.id, streamedHash(withoutCells(item)))
    for (const layer of collisionLayersIn([item])) cells.set(layer.id, streamedHash(layer.cells))
  })
  return { layers: all.update(']').digest('hex'), items, cells }
}

/**
 * A baseline that hashed whole layers, as one that hashes each chunk on its own. Whatever the world left as the template
 * had it (its whole-layer hash still matches) gets the new hashes of what it holds now, which is what the template had;
 * whatever it changed keeps its old hash, which nothing now matches, so it stays the world's own. The map is read a
 * layer at a time.
 */
export function baselineByChunk(old: Record<string, string>, read: ChunkedMapRead): Record<string, string> {
  const fresh = templateHashes(read)
  const whole = wholeLayerHashes(read)
  // Every other field is the same in the outline as it was whole: its old hash still says whether the world changed it.
  const out: Record<string, string> = { ...old, [BY_CHUNK]: '1' }
  out.layers = old.layers === whole.layers ? fresh.layers : (old.layers ?? '')
  for (const item of read.outline.layers) {
    const key = 'layers/' + item.id
    if (old[key] === undefined || old[key] !== whole.items.get(item.id)) continue
    out[key] = fresh[key]
    for (const id of storedIds(item)) {
      const cells = cellsKey(id)
      if (old[cells] !== undefined && old[cells] !== whole.cells.get(id)) continue
      if (fresh[cells] !== undefined) out[cells] = fresh[cells]
      for (const chunk of read.layers[id]?.chunks ?? []) out[chunkKey(id, chunk)] = fresh[chunkKey(id, chunk)]
    }
  }
  return out
}

registerConversion({
  id: 'world-map-baselines-by-chunk',
  domain: 'world-map-baselines',
  title: 'World map baselines by chunk',
  description: "Record what each World map copy was made from chunk by chunk, so updating it from its blueprint reads one chunk at a time. What the World changed stays its own.",
  inspect() {
    const items = pending()
    if (!items.length) return null
    return {
      affects: [
        ...items.map((item) => 'worlds/' + item.id + '/maps.json · ' + item.maps.length + ' map(s) · ' + item.maps.join(', ')),
        'Map contents, placements, bindings and saves are not changed. No files are removed.'
      ]
    }
  },
  collectBackup() {
    const files: ArchiveFileInput[] = []
    for (const item of pending()) files.push({ name: 'worlds/' + item.id + '/maps.json', data: readBytes(path.join(worlds.folder(item.id), 'maps.json')) })
    return files
  },
  apply() {
    let count = 0
    const issues: string[] = []
    for (const item of pending()) {
      for (const map of item.maps) {
        try {
          const use = worlds.outlineUse(item.id, map)
          const read = worlds.mapRead(item.id, map)
          if (!use?.templateHashes || !read) throw new Error('The map could not be read.')
          const baseline = baselineByChunk(use.templateHashes, read)
          worlds.saveUseOnly(item.id, { ...use, templateHashes: baseline })
          const saved = worlds.outlineUse(item.id, map)
          if (!saved?.templateHashes?.[BY_CHUNK]) throw new Error('Verification failed.')
          count++
        } catch (err) {
          if (isVaultLocked(err)) throw err
          issues.push(item.id + ' / ' + map + ' · ' + (err instanceof Error ? err.message : String(err)))
        }
      }
    }
    const summary = 'Recorded ' + count + ' World map baseline(s) chunk by chunk.'
    if (issues.length) throw new Error([summary, ...issues].join('\n'))
    return { summary }
  }
})
