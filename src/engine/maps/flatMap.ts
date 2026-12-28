import { findMapLayerType } from '@shared/mapLayers'

/** Telling a map a released version stored flat (a size of its own, no map layer) from one stored as maps are now. */

type Node = Record<string, unknown>
const isNode = (v: unknown): v is Node => Boolean(v) && typeof v === 'object' && !Array.isArray(v)

/** Every stored layer among layers, at any depth. */
export function storedLayersIn(layers: unknown): Node[] {
  return Array.isArray(layers) ? layers.filter(isNode).flatMap((l) => [l, ...storedLayersIn(l.layers)]) : []
}

export const isMapLayer = (l: Node): boolean => Boolean(findMapLayerType(typeof l.kind === 'string' ? l.kind : '')?.collision)

export function isFlatMap(raw: unknown): raw is Node & { size: Node; tile: Node; layers: unknown[] } {
  if (!isNode(raw) || !isNode(raw.size) || !isNode(raw.tile) || !Array.isArray(raw.layers)) return false
  return !storedLayersIn(raw.layers).some((l) => isMapLayer(l) || Array.isArray(l.chunkFiles))
}

/** A map's own file, unless it is still flat: read as it is it would come out empty, and saving that would lose it. */
export function notFlat<T>(raw: T, id: string): T {
  if (isFlatMap(raw)) throw new Error(`The map "${String((raw as Node).name || id)}" was made in an earlier Seven. Say yes to the data conversion Seven offers when it opens, and it comes across with everything on it.`)
  return raw
}
