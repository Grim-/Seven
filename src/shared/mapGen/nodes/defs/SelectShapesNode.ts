import { blurField } from 'agent_map_gen'
import { numberValue, type GraphInputSpec, type GraphNodeIO, type GraphNodeResult, type GraphOutputSpec } from '@shared/graphTypes'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { fieldValue, numIn } from '../io'

export class SelectShapesNode extends MapNodeDef {
  readonly id = 'select_shapes'
  readonly label = 'Select Shapes'
  readonly group = 'Select'
  readonly order = 320
  readonly description =
    'Where the shapes of a collection (dungeon rooms, corridors, islands) carrying a tag lie, or one shape by its number. No tag and number −1: every shape.'
  readonly inputs: readonly GraphInputSpec[] = [
    { id: 'shapes', label: 'Shapes', hint: 'Shapes to pick from', type: { type: 'shapes', rank: 'value' } },
    { id: 'index', label: 'Number', hint: 'Shape number from 0; −1 = all', type: { type: 'int', rank: 'value' }, default: numberValue('int', [-1]), span: { min: -1, max: 99, step: 1 } },
    { id: 'blur', label: 'Blur', type: { type: 'int', rank: 'value' }, default: numberValue('int', [0]), span: { min: 0, max: 16, step: 1 } }
  ]
  readonly outputs: readonly GraphOutputSpec[] = [{ id: 'mask', label: 'Selection', hint: '1 inside the chosen shapes, else 0.', type: { type: 'float', rank: 'field' } }]
  readonly params: readonly ExtensionParamField[] = [{ kind: 'text', id: 'tag', label: 'Tag', placeholder: 'any tag', default: '', group: 'Select' }]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const v = io.input('shapes')
    if (v?.kind !== 'shapes') return {}
    const { width, height, items, index } = v.shapes
    const tag = String(io.param('tag') ?? '').trim()
    const at = Math.round(numIn(io, 'index', -1))
    const picked = items.map((item, i) => (at < 0 || i === at) && (!tag || item.tags.includes(tag)))
    const sel = Float32Array.from(index, (n) => (n > 0 && picked[n - 1] ? 1 : 0))
    return { mask: fieldValue(width, height, blurField(sel, width, height, Math.round(numIn(io, 'blur', 0)))) }
  }
}

registerMapNode(new SelectShapesNode())
