import { childLayers, withChildren, type MapData, type MapLayer } from '../maps'
import type { MapEdit } from '../mapLayers/heldMap'
import { findMapLayerType, type StoredChunks } from '../mapLayers/registry'
import type { BakeHost } from './runner'

type Parts = Record<string, Record<string, unknown>>

/** Each layer of `layers` (inside groups and maps too) changed by `change`, given its type's chunked parts. */
export function eachStored(layers: readonly MapLayer[], change: (layer: Record<string, unknown>, stored: StoredChunks) => Record<string, unknown>): MapLayer[] {
  return layers.map((l) => {
    const stored = findMapLayerType(l.kind)?.stored
    const next = (stored ? change(l as unknown as Record<string, unknown>, stored) : l) as unknown as MapLayer
    const kids = childLayers(next)
    return kids ? withChildren(next, eachStored(kids, change)) : next
  })
}

/**
 * A bake host over a map held whole in memory (one being made, imported or reviewed): its outline and each layer's
 * chunks are split from it once, each batch is written back into them, and `map()` puts it back together.
 */
export class HeldBakeHost implements BakeHost {
  outline: MapData
  private readonly parts: Parts = {}
  private readonly was: Record<string, readonly string[]> = {}

  constructor(map: MapData) {
    this.outline = {
      ...map,
      layers: eachStored(map.layers, (l, stored) => {
        const { kept, chunks } = stored.split(l)
        this.parts[String(l.id)] = { ...chunks }
        this.was[String(l.id)] = Object.keys(chunks)
        return kept
      })
    }
  }

  read(layer: string, keys: readonly string[]): Record<string, unknown> {
    const own = this.parts[layer] ?? {}
    return Object.fromEntries(keys.flatMap((key) => (own[key] === undefined ? [] : [[key, own[key]]])))
  }

  kept(layer: string): readonly string[] {
    return this.was[layer] ?? []
  }

  save(edit: MapEdit): void {
    this.outline = withCellHeaders(edit.map, edit.cells)
    for (const [layer, chunks] of Object.entries(edit.parts)) {
      const own = (this.parts[layer] ??= {})
      for (const [key, part] of Object.entries(chunks)) {
        if (part === null) delete own[key]
        else own[key] = part
      }
    }
  }

  /** The map as baked so far, whole. */
  map(): MapData {
    return { ...this.outline, layers: eachStored(this.outline.layers, (l, stored) => stored.join(l, this.parts[String(l.id)] ?? {})) }
  }
}

/** A map's outline with each complete map's cells (without their chunks, as an edit carries them in `cells`) put back in it. */
export function withCellHeaders(map: MapData, cells: Record<string, unknown>): MapData {
  return { ...map, layers: eachStored(map.layers, (l) => (cells[String(l.id)] === undefined ? l : { ...l, cells: cells[String(l.id)] })) }
}

/** The edit saving an outline holding each complete map's cells (without their chunks): those cells go in `cells`, as an edit carries them. */
export function outlineCellsEdit(map: MapData, parts: MapEdit['parts']): MapEdit {
  const cells: Record<string, unknown> = {}
  const layers = eachStored(map.layers, (l) => {
    if (l.cells === undefined) return l
    const { cells: own, ...rest } = l
    const { chunks: _none, ...header } = own as Record<string, unknown>
    cells[String(l.id)] = header
    return rest
  })
  return { map: { ...map, layers }, cells, parts }
}
