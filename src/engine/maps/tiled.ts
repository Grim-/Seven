import fs from 'node:fs'
import path from 'node:path'
import { DOMParser } from 'linkedom'
import { ANY_ZOOM, type MapLayer, type TileLayerData, type Tileset } from '@shared/maps'
import { base64Bands, listBands, placedBands, readsCompression, tilesOf, type TileBands } from './tileBands'
import type { TileArea } from '@shared/mapLayers'
import { areaAround, areaFrom0, checkArea } from '@shared/mapLayers/area'
import type { Size } from '@shared/shapes'
import { MapError } from './store'
import { registerMapReader } from './mapReaders'

type Json = Record<string, unknown>

const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

function readText(file: string): string {
  if (!fs.existsSync(file)) throw new MapError(`${file} is missing. Keep the map's tilesets and pictures where the map file expects them, then import again.`)
  return fs.readFileSync(file, 'utf8')
}

function readJsonFile(file: string): Json {
  const text = readText(file)
  try {
    return JSON.parse(text) as Json
  } catch {
    throw new MapError(`${path.basename(file)} isn't a JSON map. Export it from Tiled as JSON (.tmj).`)
  }
}

function xmlTileset(text: string): Json | null {
  const doc = new DOMParser().parseFromString(text, 'text/xml')
  const t = doc.querySelector('tileset')
  if (!t) return null
  const n = (el: Element | null, name: string) => (el?.hasAttribute(name) ? Number(el.getAttribute(name)) : undefined)
  const image = doc.querySelector('tileset > image')
  return { name: t.getAttribute('name') ?? '', tilewidth: n(t, 'tilewidth'), tileheight: n(t, 'tileheight'), tilecount: n(t, 'tilecount'), columns: n(t, 'columns'), margin: n(t, 'margin'), spacing: n(t, 'spacing'), image: image?.getAttribute('source') ?? '', imagewidth: n(image, 'width'), imageheight: n(image, 'height') }
}

function jsonTileset(text: string): Json | null {
  try {
    return JSON.parse(text) as Json
  } catch {
    return null
  }
}

function readTilesetFile(file: string): Json {
  const text = readText(file)
  const found = text.trimStart().startsWith('<') ? xmlTileset(text) : jsonTileset(text)
  if (!found) throw new MapError(`${path.basename(file)} isn't a Tiled tileset Seven can read. Save it from Tiled as a .tsx or .tsj tileset.`)
  return found
}

function pngSize(file: string): Size {
  const head = Buffer.alloc(24)
  const fd = fs.openSync(file, 'r')
  try {
    fs.readSync(fd, head, 0, 24, 0)
  } finally {
    fs.closeSync(fd)
  }
  return head.toString('ascii', 1, 4) === 'PNG' ? { w: head.readUInt32BE(16), h: head.readUInt32BE(20) } : { w: 0, h: 0 }
}

/** A tile layer's data (or one infinite chunk's) as Tiled writes it: a list of numbers, or base64, compressed or not. */
function checkedData(raw: Json): { list: readonly unknown[] } | { text: string; compression: string } | null {
  const data = raw.data
  if (Array.isArray(data)) return { list: data }
  if (typeof data !== 'string') return null
  const compression = str(raw.compression)
  if (!readsCompression(compression)) throw new MapError(`This map's tile layers are compressed with ${compression}, which Seven can't read. In Tiled, set the layer format to CSV or Base64 (zlib) and export again.`)
  return { text: data, compression }
}

/** A finite tile layer's tiles, read a band at a time. */
function finiteBands(raw: Json, columns: number, rows: number): TileBands {
  const data = checkedData(raw)
  if (!data) return async () => undefined
  return 'list' in data ? listBands(columns, rows, data.list) : base64Bands(columns, rows, data.text, data.compression)
}

/** Where one of an infinite tile layer's chunks sits; refused when it isn't whole tiles within a map's reach. */
function chunkArea(raw: Json): TileArea {
  const area = { column: num(raw.x), row: num(raw.y), columns: num(raw.width), rows: num(raw.height) }
  checkArea(area, 'A chunk of this map')
  return area
}

/** The tiles every infinite tile layer among `layers` (in groups too) has chunks over; null with none. */
function infiniteArea(layers: unknown): TileArea | null {
  if (!Array.isArray(layers)) return null
  return (layers as Json[])
    .flatMap((l) => (l.type === 'group' ? [infiniteArea(l.layers)] : l.type === 'tilelayer' && Array.isArray(l.chunks) ? (l.chunks as Json[]).map(chunkArea) : []))
    .reduce<TileArea | null>((all, area) => (all && area ? areaAround(all, area) : (all ?? area)), null)
}

/** An infinite tile layer's chunks laid onto Seven's chunks, read a band at a time. */
function infiniteBands(raw: Json[]): TileBands {
  return placedBands(
    raw.map((c) => {
      const data = checkedData(c)
      const { column, row, columns, rows } = chunkArea(c)
      return {
        x: column,
        y: row,
        width: columns,
        height: rows,
        tiles: async () => (!data ? [] : 'list' in data ? data.list.map((n) => num(n)) : tilesOf(data.text, data.compression))
      }
    })
  )
}

function readTileset(raw: Json, base: string, store: (file: string) => string): Tileset {
  const first = num(raw.firstgid, 1)
  const source = str(raw.source)
  const file = source ? path.resolve(base, source) : null
  const t = file ? readTilesetFile(file) : raw
  const dir = file ? path.dirname(file) : base
  const image = str(t.image)
  if (!image) throw new MapError(`The tileset ${str(t.name) || source} is a collection of separate pictures, which Seven can't read yet. Use a tileset made from one picture.`)
  const tile = { w: num(t.tilewidth, 1), h: num(t.tileheight, 1) }
  return { id: crypto.randomUUID(), name: str(t.name) || path.basename(image), image: store(path.resolve(dir, image)), first, tile, columns: Math.max(1, num(t.columns, 1)), count: num(t.tilecount), margin: num(t.margin), spacing: num(t.spacing) }
}

function base(raw: Json): Omit<MapLayer, 'kind'> {
  return { id: crypto.randomUUID(), name: str(raw.name) || 'Layer', visible: raw.visible !== false, opacity: num(raw.opacity, 1), offset: { x: num(raw.offsetx), y: num(raw.offsety) }, zoom: ANY_ZOOM }
}

/** Where a map file's layers are read into: their tiles by layer id, each read a band at a time when written. */
type Tiles = Record<string, TileBands>

function readLayer(raw: Json, map: { columns: number; rows: number }, dir: string, store: (file: string) => string, tiles: Tiles): MapLayer | null {
  if (raw.type === 'tilelayer') {
    const infinite = Array.isArray(raw.chunks)
    const { columns, rows } = map
    // Tiled writes every tile layer of a fixed-size map at the map's own size; another size would be read a row out of step.
    if (!infinite && (num(raw.width, columns) !== columns || num(raw.height, rows) !== rows)) {
      throw new MapError(`The tile layer ${str(raw.name) || 'Layer'} is not the size of its map. Open the map in Tiled, resize it and export again.`)
    }
    const layer: TileLayerData = { ...base(raw), kind: 'tiles', chunks: {} }
    // The layer is empty here: its tiles are read from the file a band at a time as they are written.
    tiles[layer.id] = infinite ? infiniteBands(raw.chunks as Json[]) : finiteBands(raw, columns, rows)
    return layer
  }
  if (raw.type === 'imagelayer') {
    const image = str(raw.image)
    if (!image) return null
    const file = path.resolve(dir, image)
    const size = raw.imagewidth && raw.imageheight ? { w: num(raw.imagewidth), h: num(raw.imageheight) } : pngSize(file)
    return { ...base(raw), kind: 'image', image: store(file), size, scale: 1, rotation: 0 }
  }
  if (raw.type === 'group') return { ...base(raw), kind: 'group', layers: readLayers(raw.layers, map, dir, store, tiles) }
  return null
}

function readLayers(raw: unknown, map: { columns: number; rows: number }, dir: string, store: (file: string) => string, tiles: Tiles): MapLayer[] {
  return Array.isArray(raw) ? (raw as Json[]).map((l) => readLayer(l, map, dir, store, tiles)).filter((l): l is MapLayer => l !== null) : []
}

registerMapReader({
  label: 'Tiled maps',
  extensions: ['tmj', 'json'],
  read(file, store) {
    const raw = readJsonFile(file)
    if (raw.type !== 'map') throw new MapError(`${path.basename(file)} isn't a Tiled map. Export the map from Tiled as JSON (.tmj).`)
    if (str(raw.orientation) !== 'orthogonal') throw new MapError(`This map is ${str(raw.orientation)}; Seven can only show orthogonal (square grid) maps so far.`)
    const dir = path.dirname(file)
    const tile = { w: num(raw.tilewidth, 1), h: num(raw.tileheight, 1) }
    const grid = { columns: num(raw.width, 1), rows: num(raw.height, 1) }
    const tiles: Tiles = {}
    const content = {
      // An infinite map covers what its chunks do, on any side of 0,0; the size the file gives means nothing there.
      area: infiniteArea(raw.layers) ?? areaFrom0(Math.max(1, grid.columns), Math.max(1, grid.rows)),
      tile,
      tilesets: Array.isArray(raw.tilesets) ? (raw.tilesets as Json[]).map((t) => readTileset(t, dir, store)) : [],
      layers: readLayers(raw.layers, grid, dir, store, tiles)
    }
    return { content, tiles }
  }
})
