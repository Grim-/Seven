import '@shared/mapGen'
import { setMapGenHost, type PicturePixels } from '@shared/mapGen/host'
import { draftDimensions } from '@shared/mapGen/boundedCache'
import { activeUse, type StoredMapRef } from '@shared/mapGen/mapRef'
import { findLayer, type MapData } from '@shared/maps'
import { readMadeWindow, storeMade, storedMadeSize, type MadeWindow, type StoredMadeWindow } from '@shared/mapGen/storedMap'
import { readOrSynthesizeMapWindow } from '@shared/mapGen/mapFromTiles'
import { eachStored } from '@shared/mapBake/heldHost'
import { areaFrom0 } from '@shared/mapLayers/area'
import { chunkKeysOver } from '@shared/mapLayers/chunk'
import { tileLayersIn } from '@shared/mapLayers/tileLayers'
import { tileAt } from '@shared/mapLayers/tileGrid'
import type { GridArea, MapValue } from '@shared/graphTypes'
import type { SpriteAtlasMeta } from '@shared/spriteAtlas'
import { bakeOutline } from '../maps/bakeHost'
import type { ChunkedMapRead } from '../maps/chunkFiles'
import { registerMapGraph } from '@shared/mapGen/nodes/library'
import { maps } from '../maps/store'
import { saves } from '../worlds/saves'
import { worlds } from '../worlds/store'
import { data } from '../data/hub'
import { readPng, type Pixels } from '../util/png'
import { mapGraphStore } from './store'
import { vaultStatus } from '../vault'

let version = 0
const bump = () => {
  version++
}
maps.on('changed', bump)
worlds.on('changed', bump)
saves.on('changed', bump)

/** Which of a World's maps a reference names: one by id, or the one its player stands on. */
function worldMapOf(ref: StoredMapRef & { kind: 'world' | 'active' }): string | null {
  if (!worlds.exists(ref.world)) return null
  return ref.kind === 'world' ? ref.map : (activeUse(worlds.meta(ref.world), worlds.outlineUses(ref.world))?.map ?? null)
}

/** The id of the map a reference names, or null when there is none. */
export const mapIdOf = (ref: StoredMapRef): string | null => (ref.kind === 'blueprint' ? ref.map : worldMapOf(ref))

/** The stored map a reference names, without its chunks (it keeps every graph, and each made map's outline); null when there is none. */
export function storedMapOutline(ref: StoredMapRef): MapData | null {
  if (ref.kind === 'blueprint') return maps.outline(ref.map)?.map ?? null
  const map = worldMapOf(ref)
  return map ? (worlds.mapOutline(ref.world, map, false)?.use.instance ?? null) : null
}

/** A stored map a reference names, to read a chunk at a time; null when there is none. */
function storedMapRead(ref: StoredMapRef): ChunkedMapRead | null {
  if (ref.kind === 'blueprint') return maps.read(ref.map)
  const map = worldMapOf(ref)
  return map ? worlds.mapRead(ref.world, map) : null
}

/**
 * What the generator made for the complete map `layer` in the stored map a reference names, over `area` (cells of that
 * complete map): only the chunks the area reaches are read. It comes from a chunk's corner and takes those chunks whole
 * (`readMadeWindow`); null when there is no made map or the area misses it.
 */
export function storedMadeWindow(ref: StoredMapRef, layer: string, area: GridArea): MadeWindow | null {
  const read = storedMapRead(ref)
  return read && madeWindowIn(read, layer, area)
}

/** `storedMadeWindow` of a stored map already being read a chunk at a time. */
export function madeWindowIn(read: ChunkedMapRead, layer: string, area: GridArea): MadeWindow | null {
  const info = read.layers[layer]
  if (!info) return null
  const outline = bakeOutline(read)
  const kept = new Set(info.chunks)
  const own = findLayer(outline.layers, layer)
  const size = own && 'made' in own ? storedMadeSize(own.made) : null
  if (!size) return null
  const keys = chunkKeysOver(area, areaFrom0(size.width, size.height)).filter((key) => kept.has(key))
  const parts = Object.fromEntries(keys.map((key) => [key, read.part(layer, key)]))
  const held = eachStored(outline.layers, (l, stored) => (String(l.id) === layer ? stored.join(l, parts) : l))
  const found = findLayer(held, layer)
  return found && 'made' in found && found.made ? readMadeWindow(found.made, area.column, area.row, area.columns, area.rows) : null
}

/**
 * Reads `area` (in map tile coordinates, including negative or stamped/expanded chunks past `layer.made`) as a
 * `MapValue`: exact stored `made` channels where available, seamlessly synthesized from ground tiles everywhere else.
 */
export function readMapWindowIn(
  read: ChunkedMapRead,
  layer: string,
  area: GridArea,
  atlasOf: (image: string) => SpriteAtlasMeta | null | undefined
): MapValue | null {
  const outline = bakeOutline(read)
  const own = findLayer(outline.layers, layer)
  if (!own || own.kind !== 'map') return null
  const madeWin = madeWindowIn(read, layer, area)
  if (
    madeWin &&
    area.column >= madeWin.column &&
    area.row >= madeWin.row &&
    area.column + area.columns <= madeWin.column + madeWin.made.map.width &&
    area.row + area.rows <= madeWin.row + madeWin.made.map.height
  ) {
    return readOrSynthesizeMapWindow(area, madeWin, () => 0, outline.tilesets, atlasOf)
  }
  const groundOutline = tileLayersIn(own.layers)[0]
  if (!groundOutline) return madeWin ? readOrSynthesizeMapWindow(area, madeWin, () => 0, outline.tilesets, atlasOf) : null
  const groundInfo = read.layers[groundOutline.id]
  const groundKept = new Set(groundInfo?.chunks ?? [])
  const tileKeys = chunkKeysOver(area).filter((k) => groundKept.has(k))
  const tileParts = Object.fromEntries(tileKeys.map((k) => [k, read.part(groundOutline.id, k)]))
  const joined = eachStored(own.layers, (l, stored) => (String(l.id) === groundOutline.id ? stored.join(l, tileParts) : l))
  const ground = tileLayersIn(joined)[0]
  return readOrSynthesizeMapWindow(area, madeWin, (c, r) => (ground ? tileAt(ground, c, r) : 0), outline.tilesets, atlasOf)
}

/** An area of map cells a request names, checked: whole numbers, from cell 0 on, at least one cell each way. */
export function checkedArea(raw: unknown): GridArea {
  const a = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const whole = (v: unknown, min: number) => typeof v === 'number' && Number.isInteger(v) && v >= min
  if (!whole(a.column, 0) || !whole(a.row, 0) || !whole(a.columns, 1) || !whole(a.rows, 1)) throw new Error('That is not an area of map cells.')
  return { column: a.column as number, row: a.row as number, columns: a.columns as number, rows: a.rows as number }
}

/** Part of a made map as sent to the window: written out, plain. */
export const plainMadeWindow = (window: MadeWindow | null): StoredMadeWindow | null =>
  window ? { column: window.column, row: window.row, made: { made: storeMade(window.made).made } } : null

/** Temporary pre-decoded PNG buffers supplied by the window for non-PNG image assets during `maps.applyGraph`. */
const suppliedPictures = new Map<string, { bytes: Uint8Array; refs: number }>()

/** Pictures decoded for the runs going on (`picturing` of them), as a run reads each a batch of chunks at a time; let go of when the last ends. */
const decodedPictures = new Map<string, Pixels>()
let picturing = 0

/** Makes `pictures` (`assetId -> base64 PNG`) available to `Image` nodes while `run` executes in the engine. */
export async function withSuppliedPictures<T>(pictures: Record<string, string> | undefined, run: () => Promise<T>): Promise<T> {
  const entries = pictures ? Object.entries(pictures) : []
  for (const [id, b64] of entries) {
    const existing = suppliedPictures.get(id)
    if (existing) existing.refs++
    else suppliedPictures.set(id, { bytes: Buffer.from(b64, 'base64'), refs: 1 })
  }
  picturing++
  try {
    return await run()
  } finally {
    if (--picturing === 0) decodedPictures.clear()
    for (const [id] of entries) {
      const existing = suppliedPictures.get(id)
      if (!existing) continue
      if (--existing.refs <= 0) suppliedPictures.delete(id)
    }
  }
}

/**
 * A decoded picture as RGBA pixels at `size` (its own when null), tiled `repeat` times, and optionally downscaled
 * proportionally to `maxSide` for Draft runs; with `area` (cells of it at that size), only those pixels. Uses bilinear
 * sampling when resizing to match canvas drawImage.
 */
export function resizePixels(
  { width: srcW, height: srcH, rgba }: Pixels,
  size: { width: number; height: number } | null,
  repeat: number,
  maxSide?: number,
  area?: GridArea
): PicturePixels {
  const fullWidth = Math.max(1, Math.round(size?.width ?? srcW))
  const fullHeight = Math.max(1, Math.round(size?.height ?? srcH))
  const scaled = maxSide && Math.max(fullWidth, fullHeight) > maxSide ? draftDimensions(fullWidth, fullHeight, maxSide) : null
  const wholeW = scaled ? scaled.width : fullWidth
  const wholeH = scaled ? scaled.height : fullHeight
  const { column, row, columns: width, rows: height } = area ?? { column: 0, row: 0, columns: wholeW, rows: wholeH }
  const reps = Math.max(1, Math.round(repeat))

  if (!area && wholeW === srcW && wholeH === srcH && reps === 1) {
    return {
      width,
      height,
      ...(scaled ? { fullWidth, fullHeight } : {}),
      data: new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength)
    }
  }

  const out = new Uint8ClampedArray(width * height * 4)
  const tileW = wholeW / reps
  const tileH = wholeH / reps
  for (let y = 0; y < height; y++) {
    const ty = (row + y) % tileH
    const sy = ((ty + 0.5) / tileH) * srcH - 0.5
    const y0 = Math.max(0, Math.min(srcH - 1, Math.floor(sy)))
    const y1 = Math.max(0, Math.min(srcH - 1, y0 + 1))
    const fy = Math.max(0, Math.min(1, sy - y0))
    const fy0 = 1 - fy
    const row0 = y0 * srcW
    const row1 = y1 * srcW
    for (let x = 0; x < width; x++) {
      const tx = (column + x) % tileW
      const sx = ((tx + 0.5) / tileW) * srcW - 0.5
      const x0 = Math.max(0, Math.min(srcW - 1, Math.floor(sx)))
      const x1 = Math.max(0, Math.min(srcW - 1, x0 + 1))
      const fx = Math.max(0, Math.min(1, sx - x0))
      const fx0 = 1 - fx
      const w00 = fx0 * fy0
      const w10 = fx * fy0
      const w01 = fx0 * fy
      const w11 = fx * fy
      const p00 = (row0 + x0) * 4
      const p10 = (row0 + x1) * 4
      const p01 = (row1 + x0) * 4
      const p11 = (row1 + x1) * 4
      const dst = (y * width + x) * 4
      out[dst] = Math.round(rgba[p00] * w00 + rgba[p10] * w10 + rgba[p01] * w01 + rgba[p11] * w11)
      out[dst + 1] = Math.round(rgba[p00 + 1] * w00 + rgba[p10 + 1] * w10 + rgba[p01 + 1] * w01 + rgba[p11 + 1] * w11)
      out[dst + 2] = Math.round(rgba[p00 + 2] * w00 + rgba[p10 + 2] * w10 + rgba[p01 + 2] * w01 + rgba[p11 + 2] * w11)
      out[dst + 3] = Math.round(rgba[p00 + 3] * w00 + rgba[p10 + 3] * w10 + rgba[p01 + 3] * w01 + rgba[p11 + 3] * w11)
    }
  }
  return {
    width,
    height,
    ...(scaled ? { fullWidth, fullHeight } : {}),
    data: out
  }
}

/** `resizePixels` of a PNG file's bytes. */
export const decodeAndResizePng = (bytes: Uint8Array, size: { width: number; height: number } | null, repeat: number, maxSide?: number, area?: GridArea): PicturePixels =>
  resizePixels(readPng(bytes), size, repeat, maxSide, area)

/** An asset's PNG decoded (from window-supplied PNG bytes for non-PNGs, else the vault's file), once per run of `withSuppliedPictures`; null when it is gone. */
function decodedPicture(asset: string): Pixels | null {
  const known = decodedPictures.get(asset)
  if (known) return known
  const supplied = suppliedPictures.get(asset)
  const meta = supplied ? null : data.assets.metaFor(asset)
  if (!supplied && !meta) return null
  const pixels = readPng(supplied ? supplied.bytes : data.assets.readBytes(meta!))
  if (picturing > 0) decodedPictures.set(asset, pixels)
  return pixels
}

/** Reads an asset's RGBA pixels in the engine. */
async function readPixelsInEngine(asset: string, size: { width: number; height: number }, repeat: number, maxSide?: number, area?: GridArea): Promise<PicturePixels | null> {
  const pixels = decodedPicture(asset)
  return pixels && resizePixels(pixels, size, repeat, maxSide, area)
}

/** Map graphs run in the engine too (Map Studio Apply, Logic Boards, Storyboards): stored maps come straight from the stores, and PNG pictures decode natively (non-PNGs via window-supplied PNG bytes). */
setMapGenHost({
  version: () => version,
  readPixels: readPixelsInEngine,
  async findMap(ref) {
    if (ref.kind === 'blueprint') return { data: storedMapOutline(ref), key: `map:${ref.map}` }
    return { data: storedMapOutline(ref), key: `world:${ref.world}:${worldMapOf(ref) ?? ''}` }
  },
  async readMade(ref, layer, area) {
    return storedMadeWindow(ref, layer, area)
  }
})

let dropSaved: (() => void)[] = []
/** Saved graphs join the graph library, so Subgraph nodes and Logic Boards can run them here too. */
export function syncSavedMapGraphs(): void {
  if (!vaultStatus().unlocked) return
  dropSaved.forEach((drop) => drop())
  dropSaved = mapGraphStore.list().map((g) => registerMapGraph({ id: g.id, label: g.name, description: g.description, group: 'Saved', graph: g }))
}
syncSavedMapGraphs()
mapGraphStore.on('changed', syncSavedMapGraphs)
