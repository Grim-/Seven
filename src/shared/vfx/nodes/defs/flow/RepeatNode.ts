import { registerVfxNode } from '../../../../extensions/vfx/nodes'
import type { MapInputSpec, MapOutputSpec } from '../../../../graphTypes'
import { EventInPort, EventOutPort } from '../../../ports'
import { boolField, floatField, intField, type ConfigField } from '../../../graph/fields'
import { VfxFlowNode } from '../../flowNode'

/** Repeats an event on a fixed interval (`count = 0` loops until Stop). */
export class RepeatNode extends VfxFlowNode {
  readonly id = 'vfx_repeat'
  readonly label = 'Repeat'
  readonly icon = 'Repeat'
  readonly order = 20
  readonly description = 'Fires Tick repeatedly at Interval ms (Count 0 = infinite until Stop), then fires Done'
  readonly ownInputs: readonly MapInputSpec[] = [
    new EventInPort('start', 'Start', { optional: false, hint: 'Begins repeating' }),
    new EventInPort('stop', 'Stop', { hint: 'Stops repeating immediately' })
  ]
  readonly outputs: readonly MapOutputSpec[] = [
    new EventOutPort('tick', 'Tick', 'Fires on each repetition'),
    new EventOutPort('done', 'Done', 'Fires after the final repetition completes')
  ]
  readonly fields: readonly ConfigField[] = [
    intField('count', 'Count (0 = ∞)', 3, { min: 0, max: 100, step: 1 }),
    floatField('intervalMs', 'Interval (ms)', 200, { min: 16, max: 10000, step: 10 }),
    boolField('immediate', 'Fire Immediately', true)
  ]
}

registerVfxNode(new RepeatNode(), 'builtin')
