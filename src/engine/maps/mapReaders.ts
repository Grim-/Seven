import path from 'node:path'
import type { MapData } from '@shared/maps'
import type { TileArea } from '@shared/mapLayers'
import { MapError } from './store'
import type { TileBands } from './tileBands'

/** A file's map: its layers and the tiles the file's map covers. */
export type MapContent = Pick<MapData, 'tile' | 'tilesets' | 'layers'> & { area: TileArea }

/** A map file as read: its map with every tile layer empty, and each tile layer's tiles (by layer id), read a band at a time. */
export interface MapFileRead {
  content: MapContent
  tiles: Record<string, TileBands>
}

export interface MapReader {
  label: string
  extensions: string[]
  read(file: string, store: (file: string) => string): MapFileRead
}

const readers: MapReader[] = []

export function registerMapReader(reader: MapReader): void {
  readers.push(reader)
}

export function mapReaders(): { label: string; extensions: string[] }[] {
  return readers.map(({ label, extensions }) => ({ label, extensions }))
}

export function readerFor(file: string): MapReader {
  const ext = path.extname(file).slice(1).toLowerCase()
  const reader = readers.find((r) => r.extensions.includes(ext))
  if (!reader) throw new MapError(`Seven can import maps from ${readers.map((r) => `${r.label} (${r.extensions.map((e) => `.${e}`).join(', ')})`).join(', ')}. ${path.basename(file)} isn't one of them.`)
  return reader
}
