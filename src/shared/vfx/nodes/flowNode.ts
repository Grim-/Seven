import type { VfxNodeIO } from '../../extensions/vfx/nodes'
import type { GraphNodeResult } from '../../graphTypes'
import type { VfxPrefab } from '../types'
import { VfxConfigNode } from './configNode'

type Config = Record<string, unknown>

/**
 * Base class for VFX event-flow control nodes (Delay, Repeat, Sequence, Chance, Cooldown).
 * Emits a `VfxFlowNodeConfig` into `prefab.eventGraph.flowNodes` for `VfxEventRouter` to execute.
 */
export abstract class VfxFlowNode extends VfxConfigNode {
  readonly group = 'Events & Flow'
  readonly tone = 'alert' as const

  configOf(io: VfxNodeIO): Config {
    return { id: io.nodeId, kind: this.id, params: super.configOf(io) }
  }

  outputsOf(io: VfxNodeIO): GraphNodeResult {
    const out: GraphNodeResult = {}
    for (const spec of this.outputs) {
      out[spec.id] = { kind: 'trigger', trigger: { event: spec.id, layerId: io.nodeId } }
    }
    return out
  }

  addTo(prefab: VfxPrefab, config: Readonly<Config>): void {
    const id = typeof config.id === 'string' ? config.id : ''
    const kind = typeof config.kind === 'string' ? config.kind : this.id
    const params = config.params && typeof config.params === 'object' ? (config.params as Record<string, unknown>) : {}
    if (!id) return
    if (!prefab.eventGraph) {
      prefab.eventGraph = { rootId: 'root', events: [], flowNodes: [], edges: [] }
    }
    prefab.eventGraph.flowNodes.push({ id, kind, params })
  }
}
