import { blurField } from 'agent_map_gen'
import { compAt, gridOf, isGrid, numberValue, type GraphInputSpec, type GraphNodeIO, type GraphNodeResult, type GraphOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { numIn } from '../io'

export class SelectTileNode extends MapNodeDef {
  readonly id = 'select_tile'
  readonly label = 'Select Tile'
  readonly group = 'Select'
  readonly order = 310
  readonly description = 'Where a Tile lies: 1 in every cell holding it, 0 elsewhere, softened across tiles by Blur. Wire a Map into Tiles to read its tiles.'
  readonly inputs: readonly GraphInputSpec[] = [
    { id: 'tiles', label: 'Tiles', hint: 'The tiles to look in (a Map gives its own).', type: { type: 'tile', rank: 'field' } },
    { id: 'tile', label: 'Tile', hint: 'The Tile to find.', type: { type: 'tile', rank: 'value' } },
    { id: 'blur', label: 'Blur', type: { type: 'int', rank: 'value' }, default: numberValue('int', [0]), span: { min: 0, max: 16, step: 1 } }
  ]
  readonly outputs: readonly GraphOutputSpec[] = [{ id: 'mask', label: 'Selection', hint: '1 where the Tile is, fading with Blur.', type: { type: 'float', rank: 'field' } }]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const tiles = io.input('tiles')
    const tile = io.input('tile')
    if (tiles?.kind !== 'tile' || tile?.kind !== 'tile' || !isGrid(tiles.code)) return {}
    const { width, height, values } = tiles.code
    const want = Math.round(compAt(tile.code, 0, width))
    const sel = Float32Array.from(values, (v) => (Math.round(v) === want ? 1 : 0))
    return { mask: numberValue('float', [gridOf(width, height, blurField(sel, width, height, Math.round(numIn(io, 'blur', 0))))]) }
  }
}

registerMapNode(new SelectTileNode())
