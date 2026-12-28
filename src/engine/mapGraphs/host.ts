import '@shared/mapGen'
import { setMapGenHost } from '@shared/mapGen/host'
import { activeUse, type StoredMapRef } from '@shared/mapGen/mapRef'
import { findLayer, type MapData } from '@shared/maps'
import { readMadeWindow, storeMade, storedMadeSize, type MadeWindow, type StoredMadeWindow } from '@shared/mapGen/storedMap'
import { eachStored } from '@shared/mapBake/heldHost'
import { areaFrom0 } from '@shared/mapLayers/area'
import { chunkKeysOver } from '@shared/mapLayers/chunk'
import type { GridArea } from '@shared/graphTypes'
import { bakeOutline } from '../maps/bakeHost'
import type { ChunkedMapRead } from '../maps/chunkFiles'
import { registerMapGraph } from '@shared/mapGen/nodes/library'
import { maps } from '../maps/store'
import { saves } from '../worlds/saves'
import { worlds } from '../worlds/store'
import { mapGraphStore } from './store'
import {vaultStatus} from "../vault";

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

/** Map graphs run in the engine too (Logic Boards, Storyboards): stored maps come straight from the stores, as outlines. Pictures need the window. */
setMapGenHost({
  version: () => version,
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
