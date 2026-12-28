import type { MapData, MapLayer } from '../maps'
import { childLayers } from '../maps'
import type { MapEdit } from '../mapLayers/heldMap'
import { eachStored, outlineCellsEdit } from './heldHost'
import type { BakeHost } from './runner'

/** The ids of `layer` and of every layer inside it. */
export function layerTree(layer: MapLayer): string[] {
  return [layer.id, ...(childLayers(layer) ?? []).flatMap(layerTree)]
}

/**
 * A map's outline with the layers `ids` holding their chunks `keys` (as `host` reads them) and nothing more: what a
 * change reaching only those chunks of those layers is made on.
 */
export function heldDraft(outline: MapData, ids: ReadonlySet<string>, keys: readonly string[], host: BakeHost): MapData {
  return { ...outline, layers: eachStored(outline.layers, (l, stored) => (ids.has(String(l.id)) ? stored.join(l, host.read(String(l.id), keys)) : l)) }
}

/**
 * The edit saving `next`, a `heldDraft` over chunks `keys` of layers `ids` changed: its outline (every chunk taken out,
 * each complete map's cells without theirs in it), and each of those chunks of those layers as it is now (null: nothing
 * there now). No other chunk is written.
 */
export function draftEdit(next: MapData, ids: ReadonlySet<string>, keys: readonly string[]): MapEdit {
  const parts: MapEdit['parts'] = {}
  const map = {
    ...next,
    layers: eachStored(next.layers, (l, stored) => {
      const { kept, chunks } = stored.split(l)
      if (ids.has(String(l.id))) parts[String(l.id)] = Object.fromEntries(keys.map((key) => [key, chunks[key] ?? null]))
      return kept
    })
  }
  return outlineCellsEdit(map, parts)
}
