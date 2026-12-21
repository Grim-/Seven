import { registerVfxNode } from '../../../../extensions/vfx/nodes'
import type { MapInputSpec, MapOutputSpec } from '../../../../graphTypes'
import { EventInPort, EventOutPort } from '../../../ports'
import { floatField, type ConfigField } from '../../../graph/fields'
import { VfxFlowNode } from '../../flowNode'

/** Delays an incoming event by `durationMs` (± optional random `jitterMs`). */
export class DelayNode extends VfxFlowNode {
  readonly id = 'vfx_delay'
  readonly label = 'Delay'
  readonly icon = 'Timer'
  readonly order = 10
  readonly description = 'Waits a set duration before forwarding the event (cancellable on Stop/Cancel)'
  readonly ownInputs: readonly MapInputSpec[] = [
    new EventInPort('in', 'In', { optional: false, hint: 'Event to delay' }),
    new EventInPort('cancel', 'Cancel', { hint: 'Cancels all pending timers on this Delay node' })
  ]
  readonly outputs: readonly MapOutputSpec[] = [new EventOutPort('out', 'Out', 'Fires after the delay elapses')]
  readonly fields: readonly ConfigField[] = [
    floatField('durationMs', 'Delay (ms)', 250, { min: 0, max: 15000, step: 10 }),
    floatField('jitterMs', 'Jitter ± (ms)', 0, { min: 0, max: 5000, step: 10 })
  ]
}

registerVfxNode(new DelayNode(), 'builtin')
