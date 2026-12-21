import { compOver, isGrid, type GraphNodeIO, type GraphNodeLook, type GraphNodeResult, type MapInputSpec, type MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { hydraulicErosion } from '../../erosion'
import { fieldValue, numIn } from '../io'
import { FloatPort, IntPort, PolyPort } from '../ports'

export class HydraulicErosionNode extends MapNodeDef {
  readonly id = 'erosion_hydraulic'
  readonly label = 'Hydraulic Erosion'
  readonly group = 'Terrain & Hydrology'
  readonly order = 133
  readonly seeded = true
  readonly description =
    'Simulates rain droplets carving gullies and depositing alluvial sediment fans across any Height field or Map. Outputs sculpted Height plus Erosion and Sediment masks for material/biome blending.'
  readonly inputs: readonly MapInputSpec[] = [
    new PolyPort('in', 'Height / Map', { hint: 'A Float height field or a Map (reads its height channel).' }),
    new IntPort('droplets', 'Droplets', { default: 12000, span: { min: 500, max: 100000, step: 500 }, hint: 'Simulated rain droplets (auto-scaled for Draft resolution).' }),
    new FloatPort('rain', 'Rain', { default: 1, span: { min: 0.1, max: 3, step: 0.1 }, section: 'Erosion' }),
    new FloatPort('erodeSpeed', 'Erode Speed', { default: 0.3, span: { min: 0.05, max: 1, step: 0.05 }, section: 'Erosion' }),
    new FloatPort('depositSpeed', 'Deposit Speed', { default: 0.3, span: { min: 0.05, max: 1, step: 0.05 }, section: 'Erosion' }),
    new FloatPort('evaporate', 'Evaporation', { default: 0.02, span: { min: 0.005, max: 0.2, step: 0.005 }, section: 'Erosion' }),
    new IntPort('radius', 'Brush Radius', { default: 3, span: { min: 1, max: 6, step: 1 }, section: 'Erosion' })
  ]
  readonly outputs: readonly MapOutputSpec[] = [
    new FloatPort('height', 'Height', { hint: 'Eroded height field.' }),
    new FloatPort('erosion', 'Erosion (Gullies)', { hint: 'Normalized 0–1 mask of carved channels and steep cuts.' }),
    new FloatPort('sediment', 'Sediment (Fans)', { hint: 'Normalized 0–1 mask of alluvial deposition fans.' })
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

    const res = hydraulicErosion(height, w, h, io.seed, {
      droplets: Math.round(numIn(io, 'droplets', 12000)),
      rain: numIn(io, 'rain', 1),
      erodeSpeed: numIn(io, 'erodeSpeed', 0.3),
      depositSpeed: numIn(io, 'depositSpeed', 0.3),
      evaporate: numIn(io, 'evaporate', 0.02),
      radius: Math.round(numIn(io, 'radius', 3))
    })

    return {
      height: fieldValue(w, h, res.height),
      erosion: fieldValue(w, h, res.erosion),
      sediment: fieldValue(w, h, res.sediment)
    }
  }
}

registerMapNode(new HydraulicErosionNode())
