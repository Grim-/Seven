import { cutField, grownArea, type AreaInputs, type GraphNodeIO, type GridArea, type MapInputSpec, type MapOutputSpec } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { thermalOver, thermalPasses, type ErodedArea } from '../../erosion'
import { ErosionNodeDef, spreadHeightIn, type ErosionScale } from '../kinds/ErosionNodeDef'
import { numIn } from '../io'
import { FloatPort, IntPort, heightOrMapPort } from '../ports'

export class ThermalErosionNode extends ErosionNodeDef<null> {
  readonly id = 'erosion_thermal'
  readonly label = 'Thermal Erosion'
  readonly order = 134
  readonly description =
    'Relaxes overly steep cliffs into natural talus/scree slopes across any Height field or Map. Outputs sculpted Height plus exposed bedrock Erosion and Talus apron masks.'
  readonly inputs: readonly MapInputSpec[] = [
    heightOrMapPort(),
    new IntPort('iterations', 'Iterations', { default: 24, span: { min: 1, max: 200, step: 2 }, hint: 'Number of relaxation passes.' }),
    new FloatPort('talus', 'Talus Angle', { default: 0.04, span: { min: 0.005, max: 0.5, step: 0.005 }, section: 'Thermal', hint: 'Normalized slope threshold above which rock slips downhill.' }),
    new FloatPort('strength', 'Strength', { default: 0.45, span: { min: 0.05, max: 1, step: 0.05 }, section: 'Thermal' })
  ]
  readonly takenPort: MapOutputSpec = new FloatPort('erosion', 'Erosion (Bedrock)', { hint: 'Normalized 0–1 mask of exposed steep cliff faces.' })
  readonly laidPort: MapOutputSpec = new FloatPort('talus', 'Talus (Scree)', { hint: 'Normalized 0–1 mask of scree/debris aprons at cliff bases.' })

  keep(): null {
    return null
  }

  /** Each pass moves rock one cell: it reads one cell more than its passes around the area. */
  async erode(io: GraphNodeIO, read: AreaInputs, area: GridArea, scale: ErosionScale): Promise<ErodedArea> {
    const opts = { iterations: Math.round(numIn(io, 'iterations', 24)), talus: numIn(io, 'talus', 0.04), strength: numIn(io, 'strength', 0.45) }
    const over = grownArea(area, thermalPasses(opts.iterations) + 1, io.extent.width, io.extent.height)
    const eroded = thermalOver(await spreadHeightIn(read, over, scale), over, io.extent, opts)
    return { height: cutField(eroded.height, over, area), eroded: cutField(eroded.eroded, over, area), deposited: cutField(eroded.deposited, over, area) }
  }
}

registerMapNode(new ThermalErosionNode())
