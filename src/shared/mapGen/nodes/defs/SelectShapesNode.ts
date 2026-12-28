import { blurField } from 'agent_map_gen'
import { isGrid, type MapInputSpec, type GraphNodeIO, type GraphNodeResult, type MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { blurReach, fieldValue, numIn } from '../io'
import { blurPasses } from '../passes'
import { IntPort, blurPort, regionsPort, selectionPort } from '../ports'

export class SelectShapesNode extends MapNodeDef {
  readonly id = 'select_shapes'
  readonly label = 'Select Region'
  readonly group = 'Select & Analyze'
  readonly order = 320
  readonly description = 'Turns an ID grid (rooms, corridors, plates, landmarks) into a 0–1 mask: pick one region ID, or −1 for every non-zero region.'
  readonly inputs: readonly MapInputSpec[] = [
    regionsPort(),
    new IntPort('index', 'Region ID', { hint: 'Region ID to isolate (1+); −1 = all non-zero', default: -1, span: { min: -1, max: 99, step: 1 } }),
    blurPort()
  ]
  /** Each cell reads as far as its Blur. */
  readonly reach = blurReach
  readonly passes = blurPasses((io) => this.evaluate(io))
  readonly outputs: readonly MapOutputSpec[] = [selectionPort()]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const v = io.input('shapes')
    const comp = v?.kind === 'number' ? v.lanes[0] : undefined
    if (!comp || !isGrid(comp)) return {}
    const { width, height, values } = comp
    const target = Math.round(numIn(io, 'index', -1))
    const sel = Float32Array.from(values, (raw) => {
      const id = Math.round(raw)
      return id > 0 && (target < 0 || id === target) ? 1 : 0
    })
    return { mask: fieldValue(width, height, blurField(sel, width, height, Math.round(numIn(io, 'blur', 0)))) }
  }
}

registerMapNode(new SelectShapesNode())
