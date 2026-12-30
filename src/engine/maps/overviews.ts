import fs from 'node:fs'
import path from 'node:path'
import { eachChunkedTop, terrainLayers, type ChunkRead } from '@shared/game/mapTerrain'
import { COLLISION_CHUNK, chunkCorner, isChunkKey } from '@shared/mapLayers/chunk'
import { GID_MASK } from '@shared/mapLayers/tileLayers'
import { checkTileChunk } from '@shared/mapLayers/tileGrid'
import { OVERVIEW_PIXELS, overviewChildren, overviewKeyOf, overviewLevels, overviewParent } from '@shared/mapLayers/overview'
import { spaceArea, type MapData, type Tileset } from '@shared/maps'
import { mapLayerHolding, mapSpace, mapSpaces } from '@shared/mapLayers/completeMap'
import { data } from '../data/hub'
import { isVaultLocked } from '@shared/sealed'
import { removePath } from '../util/fs'
import { noteFailure } from '../util/report'
import { readPng } from '../util/png'
import type { ChunkedMapRead } from './chunkFiles'
import { ChunkPictureFiles } from './chunkPictures'

/** The folder beside a map's chunk folder its overview is kept in. */
export const OVERVIEW_FOLDER = '.overview'
/** What a picture's file name ends in, after its key with `_` for the comma. */
const PICTURE = '.rgba'
/** A map layer id as a folder name: nothing that could leave the overview folder. */
const SPACE = /^[A-Za-z0-9_-]+$/
/** The file that says an overview was made for its whole map. */
const READY = 'ready'
/** The most levels a map can have (a map 2³⁰ chunks across). */
const MOST_LEVELS = 31

/** Each tile's average colour (red, green, blue, alpha) in a tileset, by tile index; kept per picture and its size. */
type TileColours = { stamp: string; colours: Uint8Array }

const tileColourCache = new Map<string, TileColours>()

/** The average colour of every tile of a tileset (four bytes each, by tile index), from its picture. */
function tileColours(tileset: Tileset): Uint8Array {
  const meta = data.assets.metaFor(tileset.image)
  if (!meta) throw new Error(`Tileset ${tileset.name} has no picture.`)
  const stamp = `${meta.id}:${meta.fingerprint ?? meta.size}:${tileset.tile.w}x${tileset.tile.h}:${tileset.columns}:${tileset.count}:${tileset.margin}:${tileset.spacing}`
  const known = tileColourCache.get(tileset.image)
  if (known?.stamp === stamp) return known.colours
  const picture = readPng(data.assets.readBytes(meta))
  const colours = new Uint8Array(tileset.count * 4)
  for (let i = 0; i < tileset.count; i++) {
    const x0 = tileset.margin + (i % tileset.columns) * (tileset.tile.w + tileset.spacing)
    const y0 = tileset.margin + Math.floor(i / tileset.columns) * (tileset.tile.h + tileset.spacing)
    let r = 0
    let g = 0
    let b = 0
    let a = 0
    let n = 0
    for (let y = y0; y < Math.min(picture.height, y0 + tileset.tile.h); y++) {
      for (let x = x0; x < Math.min(picture.width, x0 + tileset.tile.w); x++) {
        const p = (y * picture.width + x) * 4
        const alpha = picture.rgba[p + 3]
        r += picture.rgba[p] * alpha
        g += picture.rgba[p + 1] * alpha
        b += picture.rgba[p + 2] * alpha
        a += alpha
        n++
      }
    }
    if (!a) continue
    colours.set([Math.round(r / a), Math.round(g / a), Math.round(b / a), Math.round(a / n)], i * 4)
  }
  tileColourCache.set(tileset.image, { stamp, colours })
  return colours
}

/** The colour of a tile by its gid on a map (four bytes, transparent for none). */
function colourer(map: MapData): (gid: number) => ArrayLike<number> | null {
  const sets = [...map.tilesets].sort((a, b) => b.first - a.first)
  const coloursOf = new Map<Tileset, Uint8Array>()
  return (gid) => {
    const id = gid & GID_MASK
    if (!id) return null
    const set = sets.find((s) => s.first <= id)
    if (!set) return null
    const index = id - set.first
    if (index >= set.count) return null
    const colours = coloursOf.get(set) ?? coloursOf.set(set, tileColours(set)).get(set)!
    return colours.subarray(index * 4, index * 4 + 4)
  }
}

/**
 * A map's overview (`overviewLevels`), one per map layer (its space), kept as one small picture file a key per level
 * in a folder of `dir` per map layer, never in the folder of its chunks. Only what a change touched is made again: the level-0 picture of each chunk changed and the pictures
 * above it.
 */
export class MapOverviews {
  /** The pictures its chunks are drawn from closer in, made and kept with the overview. */
  readonly chunkPictures = new ChunkPictureFiles((space) => this.spaceDir(space))

  constructor(private readonly dir: string) {}

  private spaceDir(space: string): string {
    if (!SPACE.test(space)) throw new Error(`Invalid map layer ${space}.`)
    return path.join(this.dir, space)
  }

  private file(space: string, level: number, key: string): string {
    if (!Number.isInteger(level) || level < 0 || level >= MOST_LEVELS) throw new Error(`There is no overview level ${level}.`)
    if (!isChunkKey(key)) throw new Error(`Invalid overview key ${key}.`)
    return path.join(this.levelDir(space, level), key.replace(',', '_') + PICTURE)
  }

  private levelDir(space: string, level: number): string {
    return path.join(this.spaceDir(space), String(level))
  }

  /** The pictures one level keeps, by key; null when it was never made. */
  private kept(space: string, level: number): string[] | null {
    const dir = this.levelDir(space, level)
    if (!fs.existsSync(dir)) return null
    return fs.readdirSync(dir).flatMap((name) => {
      const key = name.endsWith(PICTURE) ? name.slice(0, -PICTURE.length).replace('_', ',') : ''
      return isChunkKey(key) ? [key] : []
    })
  }

  private load(space: string, level: number, key: string): Uint8Array | null {
    const file = this.file(space, level, key)
    return fs.existsSync(file) ? new Uint8Array(fs.readFileSync(file)) : null
  }

  private keep(space: string, level: number, key: string, pixels: Uint8Array | null): void {
    const file = this.file(space, level, key)
    if (!pixels || !pixels.some((_, i) => i % 4 === 3 && pixels[i] > 0)) {
      removePath(file)
      return
    }
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, pixels)
  }

  /** Some pictures of one level of one map layer, by key (base64 of their pixels; null for none). */
  read(space: string, level: number, keys: readonly string[]): Record<string, string | null> {
    return Object.fromEntries(
      keys.map((key) => {
        const pixels = this.load(space, level, key)
        return [key, pixels ? Buffer.from(pixels).toString('base64') : null]
      })
    )
  }

  /**
   * Whether the overview was made for the whole map (since then each save keeps it current); a map kept from before has
   * none, nor has one whose pictures were made for another chunk size.
   */
  get ready(): boolean {
    return fs.existsSync(path.join(this.dir, READY)) && this.picturesFit()
  }

  /** Whether its pictures are `OVERVIEW_PIXELS` a side; they are all made alike, so one tells. */
  private picturesFit(): boolean {
    for (const entry of fs.readdirSync(this.dir, { withFileTypes: true })) {
      if (!entry.isDirectory() || !SPACE.test(entry.name)) continue
      const [key] = this.kept(entry.name, 0) ?? []
      if (key) return fs.statSync(this.file(entry.name, 0, key)).size === OVERVIEW_PIXELS * OVERVIEW_PIXELS * 4
    }
    return true
  }

  /**
   * Makes again the pictures of the chunks `keys` names in each map layer (level 0) and every picture above them, from
   * the map as `read` reads it; `whole` when `keys` are every chunk the map has (it is then ready). The pictures of a
   * map layer the map no longer has are let go.
   */
  rebuild(read: ChunkedMapRead, keys: ReadonlyMap<string, Iterable<string>>, whole = false): void {
    const colour = colourer(read.outline)
    const chunkRead = { keys: (layer: string) => read.layers[layer]?.chunks ?? [], read: (want: Record<string, string[]>) => partsOf(read, want) }
    const spaces = mapSpaces(read.outline)
    for (const space of spaces) this.rebuildSpace(read, space.id, colour, chunkRead, [...(keys.get(space.id) ?? [])].filter(isChunkKey))
    const kept = new Set(spaces.map((s) => s.id))
    if (fs.existsSync(this.dir)) {
      for (const entry of fs.readdirSync(this.dir, { withFileTypes: true })) if (entry.isDirectory() && !kept.has(entry.name)) removePath(path.join(this.dir, entry.name))
    }
    this.chunkPictures.rebuild(read, keys)
    if (whole) this.markReady()
  }

  private rebuildSpace(read: ChunkedMapRead, space: string, colour: (gid: number) => ArrayLike<number> | null, chunkRead: ChunkRead, asked: string[]): void {
    const changed = new Set<string>()
    const map = mapSpace(read.outline, space)
    const visited = eachChunkedTop(map, chunkRead, asked, (key, gidAt) => {
      const [column, row] = chunkCorner(key)
      const pixels = new Uint8Array(OVERVIEW_PIXELS * OVERVIEW_PIXELS * 4)
      for (let y = 0; y < COLLISION_CHUNK; y++) {
        for (let x = 0; x < COLLISION_CHUNK; x++) {
          const c = colour(gidAt(column + x, row + y))
          if (c) pixels.set(c, (y * OVERVIEW_PIXELS + x) * 4)
        }
      }
      this.keep(space, 0, key, pixels)
      changed.add(key)
    })
    // With no ground there is no overview at any level.
    const levels = visited ? overviewLevels(spaceArea(map)) : 0
    for (let level = 1; level < levels; level++) {
      const above = new Set([...changed].map((k) => overviewKeyOf(k, level)))
      // A level the map had no need of until it grew is made from every picture under it: a few, as each level is a quarter of the last.
      if (this.kept(space, level) === null) for (const key of this.kept(space, level - 1) ?? []) above.add(overviewKeyOf(key, 1))
      for (const key of above) this.keep(space, level, key, overviewParent(overviewChildren(key).map((child) => this.load(space, level - 1, child))))
    }
    // Levels a smaller map no longer has are let go, so they are made afresh if it grows again.
    for (let level = levels; level < MOST_LEVELS && fs.existsSync(this.levelDir(space, level)); level++) removePath(this.levelDir(space, level))
  }

  private markReady(): void {
    fs.mkdirSync(this.dir, { recursive: true })
    fs.writeFileSync(path.join(this.dir, READY), '')
  }

  /** Lets go of every picture (the map is gone, or made again from nothing). */
  clear(): void {
    removePath(this.dir)
  }
}

/** Some chunks of a map read a chunk at a time, as `ChunkRead` asks for them. */
function partsOf(read: ChunkedMapRead, want: Record<string, string[]>): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {}
  for (const [layer, keys] of Object.entries(want)) {
    const parts: Record<string, unknown> = {}
    for (const key of keys) {
      const part = read.part(layer, key)
      if (part === undefined) continue
      checkTileChunk(key, part)
      parts[key] = part
    }
    out[layer] = parts
  }
  return out
}

/** What a map's ground looks like is made of: its tilesets and each map layer's ground tile layers, in order. */
const groundStamp = (read: ChunkedMapRead): string =>
  JSON.stringify([read.outline.tilesets, mapSpaces(read.outline).map((s) => [s.id, terrainLayers(mapSpace(read.outline, s.id)).map((l) => l.id)])])

/** Chunk keys by the map layer they are in. */
export type SpaceKeys = Map<string, Set<string>>

/** Adds chunk keys of a layer to the map layer holding it (none when no map layer holds it). */
function addKeys(out: SpaceKeys, map: MapData, layer: string, keys: Iterable<string>): void {
  const space = mapLayerHolding(map.layers, layer)?.id
  if (!space) return
  const set = out.get(space) ?? new Set<string>()
  for (const key of keys) set.add(key)
  out.set(space, set)
}

/**
 * The chunks whose overview a save changed (`before` the map as it was, null for a new one; `after` as saved; `parts`
 * the chunks the edit wrote): every chunk when its tilesets or ground layers changed, else those written and those of
 * the layers it dropped.
 */
export function overviewChanges(before: ChunkedMapRead | null, after: ChunkedMapRead, parts: Record<string, Record<string, unknown>>): { keys: SpaceKeys; whole: boolean } {
  const keys: SpaceKeys = new Map()
  if (!before || groundStamp(before) !== groundStamp(after)) {
    for (const read of before ? [before, after] : [after]) for (const [layer, info] of Object.entries(read.layers)) addKeys(keys, read.outline, layer, info.chunks)
    return { keys, whole: true }
  }
  for (const [layer, written] of Object.entries(parts)) addKeys(keys, after.outline, layer, Object.keys(written))
  for (const [layer, info] of Object.entries(before.layers)) if (!after.layers[layer]) addKeys(keys, before.outline, layer, info.chunks)
  return { keys, whole: false }
}

/** Every chunk any layer of a map keeps, by the map layer it is in. */
export function allChunks(read: ChunkedMapRead): SpaceKeys {
  const keys: SpaceKeys = new Map()
  for (const [layer, info] of Object.entries(read.layers)) addKeys(keys, read.outline, layer, info.chunks)
  return keys
}

/** Makes again what a save changed of a map's overview and its chunks' pictures; a failure leaves them as they were and goes to Problems. */
export function keepOverview(overviews: MapOverviews, before: ChunkedMapRead | null, after: ChunkedMapRead, parts: Record<string, Record<string, unknown>>): void {
  try {
    const { keys, whole } = overviewChanges(before, after, parts)
    // A map kept from before its overview was made gets one only all at once (its conversion), never a part of one.
    // Its chunks' pictures each stand on their own.
    if (overviews.ready || !before) overviews.rebuild(after, keys, whole)
    else overviews.chunkPictures.rebuild(after, keys)
  } catch (err) {
    if (isVaultLocked(err)) throw err
    noteFailure(err, 'maps', `Could not draw the overview of ${after.outline.name}`)
  }
}

/** Overview keys sent from outside (a request), checked: throws unless each is a key. */
export function checkedKeys(keys: unknown): string[] {
  if (!Array.isArray(keys) || !keys.every(isChunkKey)) throw new Error('Overview keys must be "column,row" keys.')
  return keys
}

/** Draws a map's overview anew from all of it (a map written anew); a failure is noted, the map is still saved. */
export function redrawOverview(overviews: MapOverviews, read: ChunkedMapRead): void {
  try {
    overviews.clear()
    overviews.rebuild(read, allChunks(read), true)
  } catch (err) {
    if (isVaultLocked(err)) throw err
    noteFailure(err, 'maps', `Could not draw the overview of ${read.outline.name}`)
  }
}
