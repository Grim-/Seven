import type { GraphNodeIO, GraphNodeLook, GraphNodePasses, MapInputSpec, MapOutputSpec } from '@shared/graphTypes'
import { MapPassesNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { gatherDrainage, giveDrainage, type DrainSettings, type Drained } from '../drainage'
import { fieldValue, numIn } from '../io'
import { BoolPort, FloatPort, IntPort, PolyPort } from '../ports'

export class FlowAccumulationNode extends MapPassesNodeDef {
  readonly id = 'flow_accumulation'
  readonly label = 'Flow & Drainage'
  readonly group = 'Terrain & Hydrology'
  readonly order = 132
  readonly description =
    'D8 steepest-descent drainage pass over any Height field or Map: outputs log-normalized Flow, thresholded Rivers mask, and Watershed basin IDs (plugs straight into Fill Map).'
  readonly inputs: readonly MapInputSpec[] = [
    new PolyPort('in', 'Height / Map', { hint: 'A Float height field or a Map (reads its height and land channels).' }),
    new FloatPort('land', 'Land Mask', { hint: 'Optional: cells < 0.5 act as ocean outlets.', optional: true }),
    new BoolPort('fillPits', 'Fill Depressions', { default: true, section: 'Drainage', hint: 'Raise local pits so rivers drain continuously to the edge or sea.' }),
    new FloatPort('riverThreshold', 'River Threshold', { default: 0.62, span: { min: 0.05, max: 0.99, step: 0.01 }, section: 'Drainage', hint: 'Minimum normalized flow to mark as river.' }),
    new IntPort('maxRiverWidth', 'Max River Width', { default: 2, span: { min: 1, max: 6, step: 1 }, section: 'Drainage', hint: 'River width in tiles at peak flow.' })
  ]
  readonly outputs: readonly MapOutputSpec[] = [
    new FloatPort('flow', 'Flow', { hint: 'Log-normalized drainage accumulation (0–1).' }),
    new FloatPort('rivers', 'Rivers', { hint: 'Binary river mask (0/1) where flow exceeds threshold.' }),
    new FloatPort('watersheds', 'Watersheds', { hint: 'Basin ID grid (1..N) — each valley shares one ID.' })
  ]
  readonly look: GraphNodeLook = { picture: 'flow' }

  private settings(io: GraphNodeIO): DrainSettings {
    return {
      fillPits: numIn(io, 'fillPits', 1) > 0,
      riverThreshold: Math.max(0.05, Math.min(0.99, numIn(io, 'riverThreshold', 0.62))),
      maxRiverWidth: Math.max(1, Math.min(6, Math.round(numIn(io, 'maxRiverWidth', 2))))
    }
  }

  /** Water gathers from everything uphill, however far: drainage settles over all of the map a chunk at a time. */
  readonly passes: GraphNodePasses<GraphNodeIO, Drained | null> = {
    gather: async (io, read) => {
      const src = io.input('in')
      if (src?.kind === 'map' && !src.map.channels.height) {
        io.issue('The map has no height channel; wire Elevation first or pass a Float height field.')
        return null
      }
      return src?.kind === 'map' || src?.kind === 'number' ? gatherDrainage(io, read, this.settings(io)) : null
    },
    give: async (io, drained, read) => {
      if (!drained) return {}
      const { flow, rivers, watersheds } = await giveDrainage(io, read, this.settings(io), drained)
      return { flow: fieldValue(io.width, io.height, flow), rivers: fieldValue(io.width, io.height, rivers), watersheds: fieldValue(io.width, io.height, watersheds) }
    }
  }
}

registerMapNode(new FlowAccumulationNode())
