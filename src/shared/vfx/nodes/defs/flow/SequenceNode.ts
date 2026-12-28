import { registerVfxNode, type VfxNodeIO } from '../../../../extensions/vfx/nodes'
import type { GraphNodeResult, MapInputSpec, MapOutputSpec } from '../../../../graphTypes'
import { EventInPort, EventOutPort, FloatInPort } from '../../../ports'
import type { ConfigField } from '../../../graph/fields'
import { VfxFlowNode } from '../../flowNode'

/** Fires every connected step on `Then` in vertical order, optionally staggered by `Stagger (ms)` between steps. */
export class SequenceNode extends VfxFlowNode {
  readonly id = 'vfx_sequence'
  readonly label = 'Sequence'
  readonly icon = 'ListOrdered'
  readonly order = 30
  readonly description = 'Fires each connected step on Then in order, optionally staggered by Stagger (ms)'
  readonly ownInputs: readonly MapInputSpec[] = [
    new EventInPort('in', 'Run', { optional: false, hint: 'Starts running the sequence' }),
    new EventInPort('cancel', 'Cancel', { hint: 'Cancels any remaining delayed steps' })
  ]
  readonly outputs: readonly MapOutputSpec[] = [
    new EventOutPort('then', 'Then', 'Connect steps in any number; drag up or down to change run order', {
      ordered: true,
      addStepLabel: 'Add step'
    })
  ]
  readonly fields: readonly ConfigField[] = [
    {
      input: new FloatInPort('staggerMs', 'Stagger (ms)', 120, {
        span: { min: 0, max: 5000, step: 10 },
        hint: 'Delay in milliseconds between each step in the sequence (0 fires all steps back-to-back)'
      }),
      keys: ['staggerMs']
    }
  ]

  outputsOf(io: VfxNodeIO): GraphNodeResult {
    return {
      then: { kind: 'trigger', trigger: { event: 'then', layerId: io.nodeId } }
    }
  }
}

registerVfxNode(new SequenceNode(), 'builtin')
