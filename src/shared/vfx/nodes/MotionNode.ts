import type { VfxNodeIO } from '../../extensions/vfx/nodes'
import type { GraphNodeResult, MapOutputSpec } from '../../graphTypes'
import type { MotionDriver } from '../motion/registry'
import { MotionOutPort } from '../ports'
import { fieldsOfParams, type ChoiceField, type ConfigField } from '../graph/fields'
import { VfxConfigNode } from './configNode'

export const motionNodeId = (kind: string) => `motion:${kind}`

/** A motion driver as a composable node outputting `vfxMotion` to wire into any layer. */
export class MotionNode extends VfxConfigNode {
  readonly id: string
  readonly label: string
  readonly group = 'Shapes & Motion'
  readonly subgroup = 'Motion Drivers'
  readonly icon?: string
  readonly description?: string
  readonly tone = 'purple' as const
  readonly outputs: readonly MapOutputSpec[] = [new MotionOutPort('motion', 'Motion')]
  readonly fields: readonly ConfigField[]
  private readonly own: readonly ChoiceField[]

  constructor(private readonly driver: MotionDriver) {
    super()
    this.id = motionNodeId(driver.kind)
    this.label = driver.label
    if (driver.icon) this.icon = driver.icon
    if (driver.description) this.description = driver.description
    const { fields, choices } = fieldsOfParams(driver.params ?? [])
    this.fields = fields
    this.own = choices
  }

  get choices(): readonly ChoiceField[] {
    return this.own
  }

  evaluate(io: VfxNodeIO): GraphNodeResult {
    return { motion: { kind: 'vfxMotion', motion: { kind: this.driver.kind, params: this.configOf(io) } } }
  }
}
