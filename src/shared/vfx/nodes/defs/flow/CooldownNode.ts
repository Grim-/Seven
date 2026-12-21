import { registerVfxNode } from '../../../../extensions/vfx/nodes'
import type { MapInputSpec, MapOutputSpec } from '../../../../graphTypes'
import { EventInPort, EventOutPort } from '../../../ports'
import { floatField, type ConfigField } from '../../../graph/fields'
import { VfxFlowNode } from '../../flowNode'

/** Throttles high-frequency events (e.g. On Particle Death) to at most once per Cooldown ms. */
export class CooldownNode extends VfxFlowNode {
  readonly id = 'vfx_cooldown'
  readonly label = 'Cooldown'
  readonly icon = 'ShieldAlert'
  readonly order = 50
  readonly description = 'Forwards an event at most once per Cooldown ms (great for throttling On Particle Death)'
  readonly ownInputs: readonly MapInputSpec[] = [
    new EventInPort('in', 'In', { optional: false, hint: 'Event to throttle' }),
    new EventInPort('reset', 'Reset', { hint: 'Clears the cooldown immediately' })
  ]
  readonly outputs: readonly MapOutputSpec[] = [new EventOutPort('out', 'Out', 'Fires when not on cooldown')]
  readonly fields: readonly ConfigField[] = [floatField('cooldownMs', 'Cooldown (ms)', 150, { min: 0, max: 10000, step: 10 })]
}

registerVfxNode(new CooldownNode(), 'builtin')
