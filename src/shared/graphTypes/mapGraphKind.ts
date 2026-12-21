import type { GraphEnv, GraphKind } from './evaluate'
import type { GraphNodeIO } from './graph'

/** What a map graph runs with: the grid its per-cell values are laid over, and an optional Draft max-side cap. */
export interface MapGraphEnv extends GraphEnv {
  width: number
  height: number
  /** When set, Map Root scales its target size proportionally to fit within `maxSide` tiles (Draft preview). */
  maxSide?: number
}

/**
 * Map graphs: a node's result depends on the grid size and seed; the entry node's Map sets them for
 * the nodes after it; a node's Map inputs are read first, and its other wires are converted against
 * the first Map it is given (Biomes read its channels per cell).
 */
export const MAP_GRAPH_KIND: GraphKind<MapGraphEnv, GraphNodeIO> = {
  id: 'map',
  envKey: (env) => `${env.width}x${env.height}|${env.seed}|${env.maxSide ?? 0}`,
  adoptEntry(env, outputs) {
    const map = Object.values(outputs).find((v) => v?.kind === 'map')
    return map?.kind === 'map' ? { ...env, width: map.map.width, height: map.map.height, seed: map.map.seed } : env
  },
  readFirst: (spec) => spec.type.type === 'map',
  convertBase(env, read) {
    const map = read.find((v) => v?.kind === 'map')
    return { width: env.width, height: env.height, map: map?.kind === 'map' ? map.map : null }
  },
  nodeIO: (io, env) => ({ ...io, width: env.width, height: env.height })
}
