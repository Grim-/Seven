import type { GraphEnv, GraphKind } from '../../graphTypes'
import type { VfxNodeIO } from '../../extensions/vfx/nodes'

/**
 * VFX graphs: one value per port, no grid. A node's result depends only on the seed; nothing is read
 * first; conversions work on single values (a 1×1 grid with no Map).
 */
export const VFX_GRAPH_KIND: GraphKind<GraphEnv, VfxNodeIO> = {
  id: 'vfx',
  envKey: (env) => `${env.seed}`,
  convertBase: () => ({ width: 1, height: 1, map: null }),
  nodeIO: (io) => io
}
