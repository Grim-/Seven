import { registerVfxNode, type VfxNodeIO } from '../../../../extensions/vfx/nodes'
import { inlineKey, type GraphNodeResult, type MapInputSpec, type MapOutputSpec } from '../../../../graphTypes'
import { EventInPort, EventOutPort } from '../../../ports'
import { floatField, intField, type ConfigField } from '../../../graph/fields'
import { VfxFlowNode } from '../../flowNode'

const clampSteps = (raw: unknown): number => {
  const n = typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : 3
  return Math.max(2, Math.min(8, n))
}

/** Fires Step 1..N in order with optional stagger delay between each step. */
export class SequenceNode extends VfxFlowNode {
  readonly id = 'vfx_sequence'
  readonly label = 'Sequence'
  readonly icon = 'ListOrdered'
  readonly order = 30
  readonly description = 'Fires Step 1..N in order, optionally staggered by Stagger ms'
  readonly ownInputs: readonly MapInputSpec[] = [
    new EventInPort('in', 'In', { optional: false, hint: 'Starts the sequence' }),
    new EventInPort('cancel', 'Cancel', { hint: 'Cancels any remaining staggered steps' })
  ]
  readonly outputs: readonly MapOutputSpec[] = [
    new EventOutPort('step1', 'Step 1'),
    new EventOutPort('step2', 'Step 2')
  ]
  readonly fields: readonly ConfigField[] = [
    intField('steps', 'Steps', 3, { min: 2, max: 8, step: 1 }),
    floatField('staggerMs', 'Stagger (ms)', 120, { min: 0, max: 5000, step: 10 })
  ]

  outputsFor(params: Record<string, unknown>): readonly MapOutputSpec[] {
    const count = clampSteps(params[inlineKey('steps')] ?? params.steps)
    const extra: MapOutputSpec[] = []
    for (let i = 3; i <= count; i++) {
      extra.push(new EventOutPort(`step${i}`, `Step ${i}`))
    }
    return extra
  }

  outputsOf(io: VfxNodeIO): GraphNodeResult {
    const stepVal = io.input('steps')
    const count = clampSteps(stepVal?.kind === 'number' && typeof stepVal.lanes[0] === 'number' ? stepVal.lanes[0] : 3)
    const out: GraphNodeResult = {}
    for (let i = 1; i <= count; i++) {
      out[`step${i}`] = { kind: 'trigger', trigger: { event: `step${i}`, layerId: io.nodeId } }
    }
    return out
  }
}

registerVfxNode(new SequenceNode(), 'builtin')
