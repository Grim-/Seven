import fs from 'node:fs'
import path from 'node:path'
import { isVaultLocked } from '@shared/sealed'
import { findMapLayerType } from '@shared/mapLayers'
import { chunkFolderName, eachLayer, readChunkParts, writeChunkFile, type ChunkParts } from '../../maps/chunkFiles'
import { maps } from '../../maps/store'
import type { ArchiveFileInput } from '../../portability/archive'
import { readBytes, readJson, writeJson } from '../../util/fs'
import { dataRoot } from '../../util/paths'
import { worlds } from '../../worlds/store'
import { registerConversion } from '../registry'

type Node = Record<string, unknown>

const isNode = (v: unknown): v is Node => Boolean(v) && typeof v === 'object' && !Array.isArray(v)

/** A stored map file: a Blueprint's, or a World's copy of one. */
interface MapFile {
  label: string
  /** The Blueprint the map is (or the World's copy is of). */
  map: string
  /** The World keeping the copy; none for a Blueprint. */
  world?: string
  file: string
  dir: string
}

/** A stored layer whose type kept a part whole before it was kept by chunk, still kept so (a tile layer's `tiles`, say). */
const leftWhole = (l: Node): boolean => findMapLayerType(String(l.kind))?.stored?.keptWhole?.(l) === true

/** A map file one of whose layers still keeps a part whole in it. */
const keepsWhole = (raw: unknown): boolean => {
  let found = false
  if (isNode(raw)) {
    eachLayer(raw.layers, (l) => {
      if (leftWhole(l)) found = true
      return l
    })
  }
  return found
}

function mapFiles(): MapFile[] {
  const out: MapFile[] = []
  const add = (f: MapFile) => {
    if (fs.existsSync(f.file) && keepsWhole(readJson<unknown>(f.file, null))) out.push(f)
  }
  for (const meta of maps.list()) add({ label: `maps/${meta.id}.json`, map: meta.id, file: maps.file(meta.id), dir: maps.chunkDir(meta.id) })
  for (const w of worlds.list()) {
    for (const own of worlds.mapFiles(w.id)) {
      add({ label: `worlds/${w.id}/maps/${path.basename(own.file)}`, map: own.map, world: w.id, file: own.file, dir: worlds.mapChunkDir(w.id, own.map) })
    }
  }
  return out
}

/**
 * A map file as it is kept once converted, worked out without writing anything: its own file's content (each such layer
 * without its whole part, listing its chunk files) and the chunk files to write. A chunk the layer already keeps in a
 * file of its own stays as it is: it was read from there before, not from the whole part.
 */
function converted(f: MapFile): { own: unknown; parts: ChunkParts } {
  const raw = readJson<unknown>(f.file, null)
  if (!isNode(raw)) throw new Error(`${f.label} could not be read.`)
  const parts: ChunkParts = {}
  const own = {
    ...raw,
    layers: eachLayer(raw.layers, (l, stored) => {
      if (!leftWhole(l) || !stored.fromWhole) return l
      const { chunkFiles, ...rest } = l
      const filed = new Set(Array.isArray(chunkFiles) ? chunkFiles.map(String) : [])
      const { kept, chunks } = stored.fromWhole(rest)
      parts[String(l.id)] = Object.fromEntries(Object.entries(chunks).filter(([key]) => !filed.has(key)))
      return { ...kept, chunkFiles: [...new Set([...filed, ...Object.keys(chunks)])].sort() }
    })
  }
  return { own, parts }
}

registerConversion({
  id: 'map-whole-parts',
  domain: 'map-whole-parts',
  title: 'Map tiles by chunk',
  description:
    "Maps whose tile layers still keep all their tiles in the map's own file now keep them a chunk at a time, each chunk in a file of its own, as every other map does: a map is never read whole to show part of it. Run it before saving those maps: until then they can't be saved, and their tiles can't be read.",
  blocking: true,
  inspect() {
    const found = mapFiles()
    return found.length ? { affects: [...found.map((f) => f.label), 'Nothing else in the maps is changed. No files are removed.'] } : null
  },
  collectBackup() {
    const files: ArchiveFileInput[] = []
    const add = (file: string) => {
      if (fs.existsSync(file)) files.push({ name: path.relative(dataRoot, file).replace(/\\/g, '/'), data: readBytes(file) })
    }
    for (const f of mapFiles()) {
      add(f.file)
      const raw = readJson<unknown>(f.file, null)
      if (isNode(raw)) {
        eachLayer(raw.layers, (l) => {
          const folder = path.join(f.dir, chunkFolderName(String(l.id)))
          if (leftWhole(l) && fs.existsSync(folder)) for (const name of fs.readdirSync(folder)) add(path.join(folder, name))
          return l
        })
      }
    }
    return files
  },
  apply() {
    const issues: string[] = []
    let done = 0
    for (const f of mapFiles()) {
      try {
        const c = converted(f)
        // Each chunk gets its file first, then the map's own file loses the whole part; nothing else is changed.
        for (const [id, keys] of Object.entries(c.parts)) for (const [key, part] of Object.entries(keys)) writeChunkFile(f.dir, id, key, part)
        writeJson(f.file, c.own)
        const after = readJson<unknown>(f.file, null)
        if (keepsWhole(after)) throw new Error('Verification failed: a layer still keeps a part whole.')
        for (const [id, keys] of Object.entries(c.parts)) {
          const read = readChunkParts(after, f.dir, { [id]: Object.keys(keys) })[id] ?? {}
          for (const [key, part] of Object.entries(keys)) if (JSON.stringify(read[key]) !== JSON.stringify(part)) throw new Error(`Verification failed: chunk ${key} of layer ${id}.`)
        }
        if (f.world) worlds.emit('changed', f.world)
        else maps.emit('changed', f.map)
        done++
      } catch (err) {
        if (isVaultLocked(err)) throw err
        issues.push(f.label + ' · ' + (err instanceof Error ? err.message : String(err)))
      }
    }
    const summary = `Kept tiles by chunk in ${done} map file${done === 1 ? '' : 's'}.`
    if (issues.length) throw new Error([summary, ...issues].join('\n'))
    return { summary }
  }
})
