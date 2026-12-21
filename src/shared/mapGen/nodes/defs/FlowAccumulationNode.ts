import { compOver, isGrid, type GraphNodeIO, type GraphNodeLook, type GraphNodeResult, type MapInputSpec, type MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { solveD8Drainage } from '../../hydrology'
import { fieldValue, numIn } from '../io'
import { BoolPort, FloatPort, IntPort, PolyPort } from '../ports'

export class FlowAccumulationNode extends MapNodeDef {
  readonly id = 'flow_accumulation'
  readonly label = 'Flow & Drainage'
  readonly group = 'Terrain & Hydrology'
  readonly order = 132
  readonly description =
    'D8 steepest-descent drainage pass over any Height field or Map: outputs log-normalized Flow, thresholded Rivers mask, and Watershed basin IDs (plugs straight into Randomize Biome or Fill Map).'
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

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const src = io.input('in')
    let height: Float32Array | null = null
    let land: Float32Array | null = null
    let w = io.width
    let h = io.height

    if (src?.kind === 'map') {
      w = src.map.width
      h = src.map.height
      height = src.map.channels.height ?? null
      land = src.map.channels.land ?? null
      if (!height) {
        io.issue('The map has no height channel; wire Elevation first or pass a Float height field.')
        return {}
      }
    } else if (src?.kind === 'number' && src.lanes[0] !== undefined) {
      if (isGrid(src.lanes[0])) {
        w = src.lanes[0].width
        h = src.lanes[0].height
        height = src.lanes[0].values
      } else {
        height = compOver(src.lanes[0], w, h)
      }
    } else {
      return {}
    }

    const landIn = io.input('land')
    if (landIn?.kind === 'number' && landIn.lanes[0] !== undefined) {
      land = compOver(landIn.lanes[0], w, h)
    }

    const fillPits = numIn(io, 'fillPits', 1) > 0
    const riverThreshold = Math.max(0.05, Math.min(0.99, numIn(io, 'riverThreshold', 0.62)))
    const maxRiverWidth = Math.max(1, Math.min(6, Math.round(numIn(io, 'maxRiverWidth', 2))))

    const res = solveD8Drainage(height, w, h, { land, fillPits, riverThreshold, maxRiverWidth })
    return {
      flow: fieldValue(w, h, res.flow),
      rivers: fieldValue(w, h, res.rivers),
      watersheds: fieldValue(w, h, res.watersheds)
    }
  }
}

registerMapNode(new FlowAccumulationNode())
