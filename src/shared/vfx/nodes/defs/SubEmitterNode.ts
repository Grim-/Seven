import { registerVfxNode, type VfxNodeIO } from '../../../extensions/vfx/nodes'
import type { GraphNodeResult, MapInputSpec, MapOutputSpec } from '../../../graphTypes'
import type { VfxPrefab, VfxSubEmitterRef } from '../../types'
import { EventInPort, EventOutPort } from '../../ports'
import { floatField, type ChoiceField, type ConfigField } from '../../graph/fields'
import { VfxConfigNode } from '../configNode'

type Config = Record<string, unknown>

const PREFAB: ChoiceField = {
  field: { kind: 'entity', id: 'prefabId', label: 'Prefab', entityKind: 'vfx', hint: 'The effect it plays' },
  key: 'prefabId'
}

/** Plays another VFX prefab when its Start event fires, and fires On End when that child finishes. */
export class SubEmitterNode extends VfxConfigNode {
  readonly id = 'vfx_sub_emitter'
  readonly label = 'Sub-Emitter'
  readonly group = 'Events & Flow'
  readonly icon = 'GitBranch'
  readonly tone = 'purple' as const
  readonly order = 60
  readonly description = 'Spawns another VFX prefab when its Start event fires'
  readonly ownInputs: readonly MapInputSpec[] = [new EventInPort('start', 'Start', { optional: false, hint: 'The event that spawns this sub-emitter' })]
  readonly outputs: readonly MapOutputSpec[] = [new EventOutPort('onEnd', 'On End', 'Fires when the spawned child effect finishes')]
  readonly fields: readonly ConfigField[] = [
    floatField('chance', 'Chance', 1, { min: 0, max: 1, step: 0.01 }),
    floatField('scale', 'Scale', 1, { min: 0, max: 4, step: 0.05 })
  ]

  get choices(): readonly ChoiceField[] {
    return [PREFAB]
  }

  configOf(io: VfxNodeIO): Config {
    return { id: io.nodeId, event: 'start', ...super.configOf(io) }
  }

  outputsOf(io: VfxNodeIO): GraphNodeResult {
    return { onEnd: { kind: 'trigger', trigger: { event: 'onEnd', layerId: io.nodeId } } }
  }

  addTo(prefab: VfxPrefab, config: Readonly<Config>): void {
    if (typeof config.prefabId !== 'string' || !config.prefabId) return
    prefab.subEmitters = [...(prefab.subEmitters ?? []), config as unknown as VfxSubEmitterRef]
  }
}

registerVfxNode(new SubEmitterNode(), 'builtin')
