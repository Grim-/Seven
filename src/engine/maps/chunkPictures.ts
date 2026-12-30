import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { COLLISION_CHUNK, isChunkKey } from '@shared/mapLayers/chunk'
import { mapSpaces } from '@shared/mapLayers/completeMap'
import { chunkPictureBox } from '@shared/mapLayers/detail'
import { GID_MASK, tileLayersIn } from '@shared/mapLayers/tileLayers'
import { tilesetOfTile, type MapData, type Tileset } from '@shared/maps'
import { readBytes, removePath, writeBytes } from '../util/fs'
import { writePng, type Pixels } from '../util/png'
import type { SavedChunkPictures } from '@shared/mapLayers'
import { chunkFile, chunkFolderName, fileVersion, type ChunkedMapRead } from './chunkFiles'
import { scaledTiles, tilesetLook, type TileSheet } from './tileSheets'

/** The folder of a map layer's overview its tile layers' chunk pictures are kept in, one folder a layer. */
const PICTURES = 'chunks'
/** What a picture's file name ends in, after its key with `_` for the comma. */
const PICTURE = '.picture'
const WHOLE = { columns: COLLISION_CHUNK, rows: COLLISION_CHUNK }

const hashOf = (text: string): string => createHash('sha1').update(text).digest('hex')
/** How long a picture file's stamp is: it comes first, then the PNG. */
const STAMP_LENGTH = hashOf('').length

/** What a map's chunk pictures are drawn with, as text that changes with it; null when the engine can't draw them (a tileset's picture is no PNG). */
function lookOf(map: MapData): string | null {
  const looks = map.tilesets.map((set) => ({ first: set.first, look: tilesetLook(set) }))
  return looks.some(({ look }) => look === null) ? null : JSON.stringify([chunkPictureBox(WHOLE, map.tile), map.tile, looks])
}

/** What a chunk's picture is drawn from: its tiles, and what they are drawn with. By content, so a copied map keeps its pictures. */
const stampOf = (look: string, part: unknown): string => hashOf(look + JSON.stringify(part))

/** Where one tile goes in a chunk's picture, and how it is turned. */
interface TilePlace {
  left: number
  top: number
  right: number
  bottom: number
  gid: number
}

/** Copies tile `index` of a sheet into a picture at `place`, turned and flipped as its gid says, over what is there. */
function placeTile(out: Uint32Array, bytes: Uint8Array, width: number, height: number, sheet: TileSheet, index: number, place: TilePlace): void {
  const w = place.right - place.left
  const h = place.bottom - place.top
  const [flipH, flipV, turned] = [place.gid >>> 31 === 1, ((place.gid >>> 30) & 1) === 1, ((place.gid >>> 29) & 1) === 1]
  const first = index * sheet.width * sheet.height
  const from = sheet.bytes
  for (let y = Math.max(0, -place.top); y < h && place.top + y < height; y++) {
    const v = ((flipV ? h - 1 - y : y) + 0.5) / h
    for (let x = Math.max(0, -place.left); x < w && place.left + x < width; x++) {
      const u = ((flipH ? w - 1 - x : x) + 0.5) / w
      // A tile turned on its diagonal has its sides swapped, then flipped.
      const at = first + Math.floor((turned ? u : v) * sheet.height) * sheet.width + Math.floor((turned ? v : u) * sheet.width)
      const to = (place.top + y) * width + place.left + x
      const solid = from[at * 4 + 3]
      if (!solid) continue
      const under = bytes[to * 4 + 3]
      if (solid === 255 || !under) {
        out[to] = sheet.pixels[at]
        continue
      }
      const behind = (under * (255 - solid)) / 255
      const alpha = solid + behind
      for (let c = 0; c < 3; c++) bytes[to * 4 + c] = Math.round((from[at * 4 + c] * solid + bytes[to * 4 + c] * behind) / alpha)
      bytes[to * 4 + 3] = Math.round(alpha)
    }
  }
}

/** One chunk of a tile layer (`part`: its tiles, row by row) as a picture, as a window draws it (`drawTileChunk`), at `chunkPictureBox`'s size. */
export function drawChunkPicture(part: readonly unknown[], tilesets: readonly Tileset[], tile: { w: number; h: number }): Pixels {
  const { scale, width, height } = chunkPictureBox(WHOLE, tile)
  const out = new Uint32Array(width * height)
  const rgba = new Uint8Array(out.buffer)
  const known = new Map<Tileset, TileSheet>()
  const sheetOf = (set: Tileset): TileSheet => {
    const had = known.get(set) ?? scaledTiles(set, scale)
    if (!had) throw new Error(`Tileset ${set.name} has no PNG picture to draw from.`)
    known.set(set, had)
    return had
  }
  const setOf = new Map<number, Tileset | undefined>()
  for (let row = 0; row < COLLISION_CHUNK; row++) {
    for (let column = 0; column < COLLISION_CHUNK; column++) {
      const gid = Number(part[row * COLLISION_CHUNK + column]) || 0
      if (gid <= 0) continue
      const id = gid & GID_MASK
      if (!setOf.has(id)) setOf.set(id, tilesetOfTile(tilesets, id))
      const set = setOf.get(id)
      if (!set || id - set.first >= set.count) continue
      const turned = ((gid >>> 29) & 1) === 1
      // It stands on the bottom of its square, and turns about its own middle.
      const x = column * tile.w + set.tile.w / 2
      const y = (row + 1) * tile.h - set.tile.h / 2
      const halfW = (turned ? set.tile.h : set.tile.w) / 2
      const halfH = (turned ? set.tile.w : set.tile.h) / 2
      placeTile(out, rgba, width, height, sheetOf(set), id - set.first, {
        left: Math.round((x - halfW) * scale),
        top: Math.round((y - halfH) * scale),
        right: Math.round((x + halfW) * scale),
        bottom: Math.round((y + halfH) * scale),
        gid
      })
    }
  }
  return { width, height, rgba }
}

/**
 * The pictures of a stored map's chunks, as they are drawn at middle zoom: one for each chunk of each tile layer, made as
 * the chunk is saved. Kept in the overview folder (`spaceDir`) of the map layer it is in, so they go where that goes. Each
 * says what it was drawn from, so one that no longer matches its chunk is never given.
 */
export class ChunkPictureFiles {
  constructor(private readonly spaceDir: (space: string) => string) {}

  private folder(space: string): string {
    return path.join(this.spaceDir(space), PICTURES)
  }

  private file(space: string, layer: string, key: string): string {
    if (!isChunkKey(key)) throw new Error(`Invalid map chunk ${key}.`)
    return path.join(this.folder(space), chunkFolderName(layer), key.replace(',', '_') + PICTURE)
  }

  /** The kept picture of a chunk whose stamp is `stamp` (a PNG); null when there is none, or it was drawn from something else. */
  private matching(file: string, stamp: string): Buffer | null {
    if (!fs.existsSync(file)) return null
    const kept = readBytes(file)
    return kept.toString('latin1', 0, STAMP_LENGTH) === stamp ? kept.subarray(STAMP_LENGTH) : null
  }

  /**
   * Makes the pictures of the chunks `keys` names in each map layer, for every tile layer in it, from the map as `read`
   * reads it; those already right are left. A chunk's picture goes with it, and a layer's with the layer.
   */
  rebuild(read: ChunkedMapRead, keys: ReadonlyMap<string, Iterable<string>>): void {
    const look = lookOf(read.outline)
    for (const space of mapSpaces(read.outline)) {
      const layers = tileLayersIn(space.layers)
      const folder = this.folder(space.id)
      const kept = new Set(layers.map((l) => chunkFolderName(l.id)))
      if (fs.existsSync(folder)) for (const name of fs.readdirSync(folder)) if (!kept.has(name)) removePath(path.join(folder, name))
      const changed = [...(keys.get(space.id) ?? [])].filter(isChunkKey)
      for (const layer of layers) {
        const has = new Set(read.layers[layer.id]?.chunks ?? [])
        for (const key of changed) {
          const file = this.file(space.id, layer.id, key)
          const part = look !== null && has.has(key) ? read.part(layer.id, key) : null
          if (look === null || !Array.isArray(part)) {
            if (fs.existsSync(file)) removePath(file)
            continue
          }
          const stamp = stampOf(look, part)
          if (this.matching(file, stamp)) continue
          fs.mkdirSync(path.dirname(file), { recursive: true })
          writeBytes(file, Buffer.concat([Buffer.from(stamp, 'latin1'), writePng(drawChunkPicture(part, read.outline.tilesets, read.outline.tile))]))
        }
      }
    }
  }

  /**
   * Some chunks' pictures, per tile layer by chunk key, each with the saved version of the chunk it shows (`chunkDir`:
   * where the map keeps its chunks); one that has none, or none that still matches it, is left out.
   */
  read(read: ChunkedMapRead, chunkDir: string, want: Record<string, string[]>): SavedChunkPictures {
    const look = lookOf(read.outline)
    const out: SavedChunkPictures = {}
    if (look === null) return out
    for (const space of mapSpaces(read.outline)) {
      for (const layer of tileLayersIn(space.layers)) {
        const has = new Set(read.layers[layer.id]?.chunks ?? [])
        for (const key of want[layer.id] ?? []) {
          const file = this.file(space.id, layer.id, key)
          if (!has.has(key) || !fs.existsSync(file)) continue
          const picture = this.matching(file, stampOf(look, read.part(layer.id, key)))
          if (picture) (out[layer.id] ??= {})[key] = { version: fileVersion(chunkFile(chunkDir, layer.id, key)), png: picture.toString('base64') }
        }
      }
    }
    return out
  }
}
