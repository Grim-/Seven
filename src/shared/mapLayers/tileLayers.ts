import type { MapLayer, TileLayerData } from '../maps'

/** Every tile layer, in drawing order (bottom first), including those inside groups and map layers. */
export function tileLayersIn(layers: readonly MapLayer[]): TileLayerData[] {
  return layers.flatMap((l) => (l.kind === 'tiles' ? [l] : 'layers' in l ? tileLayersIn(l.layers) : []))
}

/** The tile id in a stored gid, without its flip and turn bits. */
export const GID_MASK = 0x1fffffff
