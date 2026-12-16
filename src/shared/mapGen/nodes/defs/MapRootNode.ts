import { blankMap, mixSeed, numberValue, type GraphInputSpec, type GraphNodeIO, type GraphNodeResult, type GraphOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { numIn } from '../io'

export class MapRootNode extends MapNodeDef {
  readonly id = 'root'
  readonly label = 'Map Root'
  readonly group = 'Inputs'
  readonly order = 1
  readonly isEntry = true
  readonly description =
    'The map size and seed every node after it works with. Both can be wired: drive the size from a Vector2 or Math, the seed from a Number. It runs before everything else.'
  readonly inputs: readonly GraphInputSpec[] = [
    { id: 'size', label: 'Map Size', hint: 'Width and height in tiles.', type: { type: 'vec2', rank: 'value' }, default: numberValue('vec2', [64, 64]), span: { min: 16, max: 512, step: 8 } },
    { id: 'seed', label: 'Seed', hint: "Another seed gives another map. 0 keeps the graph's own seed.", type: { type: 'int', rank: 'value' }, default: numberValue('int', [0]), span: { min: 0, max: 9999, step: 1 } }
  ]
  readonly outputs: readonly GraphOutputSpec[] = [{ id: 'out', label: 'Blank Map', hint: 'Empty map to start from', type: { type: 'map', rank: 'value' } }]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const width = Math.max(1, Math.round(numIn(io, 'size', 64, 0)))
    const height = Math.max(1, Math.round(numIn(io, 'size', width, 1)))
    return { out: { kind: 'map', map: blankMap(width, height, mixSeed(io.seed, Math.round(numIn(io, 'seed', 0)))) } }
  }

  summarize(_params: Record<string, unknown>, outputs: GraphNodeResult | null): string {
    const out = outputs?.out
    return out?.kind === 'map' ? `${out.map.width}×${out.map.height}` : ''
  }
}

registerMapNode(new MapRootNode())
