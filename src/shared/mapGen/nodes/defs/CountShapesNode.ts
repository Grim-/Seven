import { numberValue, type GraphInputSpec, type GraphNodeIO, type GraphNodeResult, type GraphOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'

export class CountShapesNode extends MapNodeDef {
  readonly id = 'count_shapes'
  readonly label = 'Count Shapes'
  readonly group = 'Math'
  readonly order = 244
  readonly description = 'How many shapes a collection holds (rooms, corridors, islands).'
  readonly inputs: readonly GraphInputSpec[] = [{ id: 'shapes', label: 'Shapes', type: { type: 'shapes', rank: 'value' } }]
  readonly outputs: readonly GraphOutputSpec[] = [{ id: 'count', label: 'Count', type: { type: 'int', rank: 'value' } }]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const v = io.input('shapes')
    return v?.kind === 'shapes' ? { count: numberValue('int', [v.shapes.items.length]) } : {}
  }
}

registerMapNode(new CountShapesNode())
