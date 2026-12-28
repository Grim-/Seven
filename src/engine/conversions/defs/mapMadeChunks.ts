import fs from 'node:fs'
import path from 'node:path'
import { isVaultLocked } from '@shared/sealed'
import { madeKeptWhole, splitMade } from '@shared/mapGen/storedMap'
import { childLayers, cleanMap, withChildren, type MapData, type MapLayer } from '@shared/maps'
import { chunkFolderName, eachLayer, readChunkParts, readOutline, writeChunkFile, type ChunkedMapRead, type ChunkParts } from '../../maps/chunkFiles'
import { maps } from '../../maps/store'
import type { ArchiveFileInput } from '../../portability/archive'
import { readBytes, readJson, writeJson } from '../../util/fs'
import { dataRoot } from '../../util/paths'
import { BY_CHUNK } from '../../worlds/mapTemplate'
import { keptAsIs, keptHashes, rebasedBaseline, type KeptHashes } from '../../worlds/baselineRebase'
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

/** A complete map kept by chunk whose made map is still kept whole in its map's own file. */
const madeLeftWhole = (l: Node): boolean => Array.isArray(l.chunkFiles) && madeKeptWhole(l.made)

/** A map file whose complete maps still keep what their generators made whole in its own file. */
const keepsMadeWhole = (raw: unknown): boolean => {
  let found = false
  if (isNode(raw)) {
    eachLayer(raw.layers, (l) => {
      if (madeLeftWhole(l)) found = true
      return l
    })
  }
  return found
}

function mapFiles(): MapFile[] {
  const out: MapFile[] = []
  const add = (f: MapFile) => {
    if (fs.existsSync(f.file) && keepsMadeWhole(readJson<unknown>(f.file, null))) out.push(f)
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
 * A map file as it is kept once converted, worked out without writing anything: its own file's content (each made map's
 * outline in it), the chunks that change (each one a made map reaches gets its cells there, with what its file already
 * holds), the made maps' whole stored trees as they were (by layer id), and the map as read once converted.
 */
interface Converted {
  own: unknown
  parts: ChunkParts
  whole: Map<string, unknown>
  read: ChunkedMapRead
}

function converted(f: MapFile): Converted {
  const raw = readJson<unknown>(f.file, null)
  if (!isNode(raw)) throw new Error(`${f.label} could not be read.`)
  const parts: ChunkParts = {}
  const whole = new Map<string, unknown>()
  const header = {
    ...raw,
    layers: eachLayer(raw.layers, (l) => {
      if (!madeLeftWhole(l)) return l
      const id = String(l.id)
      const stored = (l.made as Node).made
      const split = splitMade({ made: stored })
      const filed = new Set((l.chunkFiles as unknown[]).map(String))
      const own = readChunkParts(raw, f.dir, { [id]: [...filed] })[id] ?? {}
      whole.set(id, stored)
      parts[id] = Object.fromEntries(Object.entries(split.chunks).map(([key, made]) => [key, { ...(isNode(own[key]) ? own[key] : {}), made }]))
      return { ...l, made: { made: split.outline.made }, chunkFiles: [...new Set([...filed, ...Object.keys(split.chunks)])].sort() }
    })
  }
  const outline = readOutline(header, f.dir, false)
  const layers = Object.fromEntries(
    Object.entries(outline.layers).map(([id, info]) => [id, { ...info, chunks: [...new Set([...info.chunks, ...Object.keys(parts[id] ?? {})])].sort() }])
  )
  const read: ChunkedMapRead = {
    outline: cleanMap(outline.map, f.map),
    layers,
    part: (layer, key) => parts[layer]?.[key] ?? readChunkParts(header, f.dir, { [layer]: [key] })[layer]?.[key]
  }
  return { own: header, parts, whole, read }
}

/** The map a converted read is of, as it was read before: each made map whole in its outline, its chunks without it. */
function asBefore(c: Converted): ChunkedMapRead {
  const swap = (list: readonly MapLayer[]): MapLayer[] =>
    list.map((layer) => {
      const kids = childLayers(layer)
      const own = kids ? withChildren(layer, swap(kids)) : layer
      return c.whole.has(layer.id) ? ({ ...own, made: { made: c.whole.get(layer.id) } } as MapLayer) : own
    })
  const before = (layer: string, key: string): unknown => {
    const part = c.read.part(layer, key)
    if (!c.whole.has(layer) || !isNode(part)) return part
    const { made: _made, ...rest } = part
    return Object.keys(rest).length ? rest : undefined
  }
  const layers = Object.fromEntries(Object.entries(c.read.layers).map(([id, info]) => [id, { ...info, chunks: info.chunks.filter((key) => before(id, key) !== undefined) }]))
  return { outline: { ...c.read.outline, layers: swap(c.read.outline.layers) } as MapData, layers, part: before }
}

registerConversion({
  id: 'map-made-chunks',
  domain: 'map-made-chunks',
  title: 'Made maps by chunk',
  description:
    "What a generator made for a map (every value behind its tiles) is now kept a chunk at a time with the map's other chunks, so a map's own file no longer holds it whole and a map is never read whole to show part of it. Each World copy's record of what it was made from is kept up to date, so updating it from its Blueprint keeps what the World changed. Run it before saving those maps: until then they can't be saved and what made them can't be read.",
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
          if (madeLeftWhole(l) && fs.existsSync(folder)) for (const name of fs.readdirSync(folder)) add(path.join(folder, name))
          return l
        })
      }
    }
    // Every World with copies of maps keeps their baselines in its map list.
    for (const w of worlds.list()) if (worlds.mapFiles(w.id).length) add(path.join(worlds.folder(w.id), 'maps.json'))
    return files
  },
  apply() {
    const work = mapFiles().map((f) => ({ f, c: converted(f) }))
    const blueprintWork = (map: string) => work.find((w) => !w.f.world && w.f.map === map) ?? null
    // Every baseline is worked out from the maps as they are, before anything is written.
    const blueprintOf = (map: string): KeptHashes | null => {
      const known = blueprintWork(map)
      if (known) return keptHashes(asBefore(known.c), known.c.read)
      const read = maps.read(map)
      return read ? keptAsIs(read) : null
    }
    /** A World copy's new baseline, and the map files it holds for (saved only once they are converted). */
    const baselines: { world: string; map: string; templateHashes: Record<string, string>; needs: MapFile[] }[] = []
    for (const w of worlds.list()) {
      for (const own of worlds.mapFiles(w.id)) {
        const copy = work.find((x) => x.f.world === w.id && x.f.map === own.map) ?? null
        const blueprint = blueprintWork(own.map)
        if (!copy && !blueprint) continue
        const use = worlds.outlineUse(w.id, own.map)
        if (!use?.templateHashes?.[BY_CHUNK]) continue
        const read = copy ? null : worlds.mapRead(w.id, own.map)
        const mine = copy ? keptHashes(asBefore(copy.c), copy.c.read) : read ? keptAsIs(read) : null
        if (!mine) continue
        const template = blueprintOf(own.map)
        const made = new Set([...(copy?.c.whole.keys() ?? []), ...(blueprint?.c.whole.keys() ?? [])])
        baselines.push({
          world: w.id,
          map: own.map,
          templateHashes: rebasedBaseline(use.templateHashes, [mine, ...(template ? [template] : [])], made),
          needs: [...(copy ? [copy.f] : []), ...(blueprint ? [blueprint.f] : [])]
        })
      }
    }
    const issues: string[] = []
    const done = new Set<MapFile>()
    for (const { f, c } of work) {
      try {
        // Only the made maps move: each chunk file gets its cells of one, then the map's own file its outline, nothing else changed.
        for (const [id, keys] of Object.entries(c.parts)) for (const [key, part] of Object.entries(keys)) writeChunkFile(f.dir, id, key, part)
        writeJson(f.file, c.own)
        const after = readJson<unknown>(f.file, null)
        if (keepsMadeWhole(after)) throw new Error('Verification failed: a made map is still kept whole.')
        for (const [id, keys] of Object.entries(c.parts)) {
          const read = readChunkParts(after, f.dir, { [id]: Object.keys(keys) })[id] ?? {}
          for (const [key, part] of Object.entries(keys)) if (JSON.stringify(read[key]) !== JSON.stringify(part)) throw new Error(`Verification failed: chunk ${key} of layer ${id}.`)
        }
        done.add(f)
      } catch (err) {
        if (isVaultLocked(err)) throw err
        issues.push(f.label + ' · ' + (err instanceof Error ? err.message : String(err)))
      }
    }
    let rebased = 0
    for (const b of baselines) {
      if (!b.needs.every((f) => done.has(f))) continue
      const use = worlds.outlineUse(b.world, b.map)
      if (!use) continue
      worlds.saveUseOnly(b.world, { ...use, templateHashes: b.templateHashes })
      if (JSON.stringify(worlds.outlineUse(b.world, b.map)?.templateHashes) !== JSON.stringify(b.templateHashes)) issues.push(`worlds/${b.world} / ${b.map} · Verification failed: its baseline.`)
      else rebased++
    }
    for (const f of done) {
      if (f.world) worlds.emit('changed', f.world)
      else maps.emit('changed', f.map)
    }
    for (const b of baselines) if (b.needs.every((f) => done.has(f))) worlds.emit('changed', b.world)
    const summary = `Kept made maps by chunk in ${done.size} map file${done.size === 1 ? '' : 's'}; brought ${rebased} World map baseline${rebased === 1 ? '' : 's'} up to date.`
    if (issues.length) throw new Error([summary, ...issues].join('\n'))
    return { summary }
  }
})
