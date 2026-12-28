import { maps } from '../../maps/store'
import { engineBakeBatch } from '../../maps/bakeBatch'
import { allChunks, type MapOverviews } from '../../maps/overviews'
import type { ChunkedMapRead } from '../../maps/chunkFiles'
import { engineWork } from '../../util/work'
import { worlds } from '../../worlds/store'
import { registerConversion } from '../registry'

/** A stored map with no overview made for all of it yet. */
interface Pending {
  label: string
  read: () => ChunkedMapRead | null
  overviews: MapOverviews
  changed: () => void
}

function pending(): Pending[] {
  const out: Pending[] = []
  for (const meta of maps.list()) {
    const overviews = maps.overviews(meta.id)
    if (!overviews.ready) out.push({ label: `maps/${meta.id}`, read: () => maps.read(meta.id), overviews, changed: () => maps.emit('changed', meta.id) })
  }
  for (const w of worlds.list()) {
    for (const { map } of worlds.mapFiles(w.id)) {
      const overviews = worlds.mapOverviews(w.id, map)
      if (!overviews.ready) out.push({ label: `worlds/${w.id}/maps/${map}`, read: () => worlds.mapRead(w.id, map), overviews, changed: () => worlds.emit('changed', w.id) })
    }
  }
  return out
}

registerConversion({
  id: 'map-overviews',
  domain: 'map-overviews',
  title: 'Map overviews',
  description:
    'Draw an overview of every map: small pictures of its ground, kept beside its chunks, so a map seen from far out draws from them instead of reading every chunk. Each map is drawn a batch of chunks at a time; the maps themselves are not changed. Until a map has one, seen from far out it reads its chunks as before.',
  inspect() {
    const found = pending()
    return found.length ? { affects: found.map((p) => p.label) } : null
  },
  // Nothing that exists is changed: the overviews are new files beside the maps.
  collectBackup: () => [],
  async apply() {
    const found = pending()
    for (const p of found) {
      const read = p.read()
      if (!read) continue
      const spaces = [...allChunks(read)].map(([space, keys]) => [space, [...keys]] as const)
      const total = spaces.reduce((n, [, keys]) => n + keys.length, 0)
      const batch = engineBakeBatch()
      await engineWork.run({ label: `Drawing the overview of ${read.outline.name}`, area: 'maps', unit: 'chunks', subject: read.outline.id, cancellable: true }, (work) => {
        work.total(Math.max(1, total))
        for (const [space, keys] of spaces) {
          for (let i = 0; i < keys.length; i += batch) {
            if (work.signal.aborted) throw new Error(`Drawing the overview of ${read.outline.name} was stopped.`)
            p.overviews.rebuild(read, new Map([[space, keys.slice(i, i + batch)]]))
            work.step(Math.min(batch, keys.length - i))
          }
        }
        // Every chunk is drawn: from now on each save keeps it current.
        p.overviews.rebuild(read, new Map(), true)
      })
      if (!p.overviews.ready) throw new Error('Could not verify the overview of ' + p.label)
      p.changed()
    }
    return { summary: `Drew the overview of ${found.length} map${found.length === 1 ? '' : 's'}.` }
  }
})
