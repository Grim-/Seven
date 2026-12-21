import { compOver, isGrid, type GraphNodeIO, type GraphNodeLook, type GraphNodeResult, type MapInputSpec, type MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { thermalErosion } from '../../erosion'
import { fieldValue, numIn } from '../io'
import { FloatPort, IntPort, PolyPort } from '../ports'

export class ThermalErosionNode extends MapNodeDef {
  readonly id = 'erosion_thermal'
  readonly label = 'Thermal Erosion'
  readonly group = 'Terrain & Hydrology'
  readonly order = 134
  readonly description =
    'Relaxes overly steep cliffs into natural talus/scree slopes across any Height field or Map. Outputs sculpted Height plus exposed bedrock Erosion and Talus apron masks.'
  readonly inputs: readonly MapInputSpec[] = [
    new PolyPort('in', 'Height / Map', { hint: 'A Float height field or a Map (reads its height channel).' }),
    new IntPort('iterations', 'Iterations', { default: 24, span: { min: 1, max: 200, step: 2 }, hint: 'Number of relaxation passes.' }),
    new FloatPort('talus', 'Talus Angle', { default: 0.04, span: { min: 0.005, max: 0.5, step: 0.005 }, section: 'Thermal', hint: 'Normalized slope threshold above which rock slips downhill.' }),
    new FloatPort('strength', 'Strength', { default: 0.45, span: { min: 0.05, max: 1, step: 0.05 }, section: 'Thermal' })
  ]
  readonly outputs: readonly MapOutputSpec[] = [
    new FloatPort('height', 'Height', { hint: 'Relaxed height field.' }),
    new FloatPort('erosion', 'Erosion (Bedrock)', { hint: 'Normalized 0–1 mask of exposed steep cliff faces.' }),
    new FloatPort('talus', 'Talus (Scree)', { hint: 'Normalized 0–1 mask of scree/debris aprons at cliff bases.' })
  ]
  readonly look: GraphNodeLook = { picture: 'height' }

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const src = io.input('in')
    let height: Float32Array | null = null
    let w = io.width
    let h = io.height

    if (src?.kind === 'map') {
      w = src.map.width
      h = src.map.height
      height = src.map.channels.height ?? null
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

    const res = thermalErosion(height, w, h, {
      iterations: Math.round(numIn(io, 'iterations', 24)),
      talus: numIn(io, 'talus', 0.04),
      strength: numIn(io, 'strength', 0.45)
    })

    return {
      height: fieldValue(w, h, res.height),
      erosion: fieldValue(w, h, res.erosion),
      talus: fieldValue(w, h, res.talus)
    }
  }
}

registerMapNode(new ThermalErosionNode())
