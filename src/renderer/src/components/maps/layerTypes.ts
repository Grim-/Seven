import type { ComponentType } from 'react'
import { childLayers, type ConditionGating, type MapLayer, type MapSpace } from '@shared/maps'
import type { ChunkDrawer, ChunkPainter, LayerPainter, PieceTiles } from '../../game/map/paint'

/** Runtime gating and flag context passed to `LayerType.resolve` when rendering a `LayerStack`. */
export interface LayerResolveContext {
  propGating?: Record<string, ConditionGating>
  flags?: Record<string, string | number | boolean>
}

export interface LayerType<L extends MapLayer = MapLayer> {
  tag: string
  /** What the layer list calls it. */
  label: (layer: L) => string
  /** Its layer list icon; `open` is whether its children are shown. */
  Icon: ComponentType<{ layer: L; open: boolean }>
  Layer: ComponentType<{ layer: L; map: MapSpace }>
  /** Optional layer-kind-specific visibility and runtime state resolution; returns `null` when hidden, or `layer` unchanged to preserve memoization. */
  resolve?: (layer: L, ctx: LayerResolveContext) => L | null
  paint?: LayerPainter<L>
  /** Paints one chunk of the layer (a layer kept in tiles): Play paints only the chunks in view, and drops the rest. */
  paintChunk?: ChunkPainter<L>
  /** Draws one chunk onto a canvas: far out, each chunk is drawn once as a small picture instead of painted in full. */
  drawChunk?: ChunkDrawer<L>
  /** The tiles one square of the layer shows: a square is painted again only when they changed. */
  pieceTiles?: PieceTiles<L>
  /** Given, it is a thing placed on the map, not a row of its own in the layer list: the list counts them under this word ('props'). */
  counted?: string
}

const types = new Map<string, LayerType>()

export function registerLayerType<K extends MapLayer['kind']>(kind: K, type: LayerType<Extract<MapLayer, { kind: K }>>): void {
  types.set(kind, type as LayerType)
}

export function layerTypeOf(layer: MapLayer): LayerType | undefined {
  return types.get(layer.kind)
}

/** The layers (at any depth) drawn as pictures from afar: those a map's far picture stands in for. */
export function layersDrawnFromAfar(layers: readonly MapLayer[]): Set<string> {
  const out = new Set<string>()
  const walk = (list: readonly MapLayer[]) => {
    for (const layer of list) {
      if (layerTypeOf(layer)?.drawChunk) out.add(layer.id)
      const kids = childLayers(layer)
      if (kids) walk(kids)
    }
  }
  walk(layers)
  return out
}
