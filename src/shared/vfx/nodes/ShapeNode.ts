import type { VfxNodeIO } from '../../extensions/vfx/nodes'
import type { GraphNodeResult, MapOutputSpec } from '../../graphTypes'
import type { SpawnShape } from '../shapes/registry'
import { ShapeOutPort } from '../ports'
import { fieldsOfParams, type ChoiceField, type ConfigField } from '../graph/fields'
import { VfxConfigNode } from './configNode'

export const shapeNodeId = (kind: string) => `shape:${kind}`

/** A spawn shape as a composable node outputting `vfxShape` to wire into any Particle Emitter. */
export class ShapeNode extends VfxConfigNode {
  readonly id: string
  readonly label: string
  readonly group = 'Shapes & Motion'
  readonly subgroup = 'Spawn Shapes'
  readonly icon?: string
  readonly description?: string
  readonly tone = 'ok' as const
  readonly outputs: readonly MapOutputSpec[] = [new ShapeOutPort('shape', 'Shape')]
  readonly fields: readonly ConfigField[]
  private readonly own: readonly ChoiceField[]

  constructor(private readonly shape: SpawnShape) {
    super()
    this.id = shapeNodeId(shape.kind)
    this.label = shape.label
    if (shape.icon) this.icon = shape.icon
    if (shape.description) this.description = shape.description
    const { fields, choices } = fieldsOfParams(shape.params ?? [])
    this.fields = fields
    this.own = choices
  }

  get choices(): readonly ChoiceField[] {
    return this.own
  }

  evaluate(io: VfxNodeIO): GraphNodeResult {
    return { shape: { kind: 'vfxShape', shape: { kind: this.shape.kind, params: this.configOf(io) } } }
  }
}
