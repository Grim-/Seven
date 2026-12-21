import { registerVfxNode } from '../../../../extensions/vfx/nodes'
import type { MapInputSpec, MapOutputSpec } from '../../../../graphTypes'
import { EventInPort, EventOutPort } from '../../../ports'
import { floatField, type ConfigField } from '../../../graph/fields'
import { VfxFlowNode } from '../../flowNode'

/** Probabilistic event gate: routes In to Pass with probability `chance`, otherwise Fail. */
export class ChanceNode extends VfxFlowNode {
  readonly id = 'vfx_chance'
  readonly label = 'Chance'
  readonly icon = 'Dice5'
  readonly order = 40
  readonly description = 'Routes incoming events to Pass or Fail based on probability (0..1)'
  readonly ownInputs: readonly MapInputSpec[] = [new EventInPort('in', 'In', { optional: false, hint: 'Incoming event' })]
  readonly outputs: readonly MapOutputSpec[] = [
    new EventOutPort('pass', 'Pass', 'Fires when the roll succeeds'),
    new EventOutPort('fail', 'Fail', 'Fires when the roll fails')
  ]
  readonly fields: readonly ConfigField[] = [floatField('chance', 'Chance (0–1)', 0.5, { min: 0, max: 1, step: 0.05 })]
}

registerVfxNode(new ChanceNode(), 'builtin')
