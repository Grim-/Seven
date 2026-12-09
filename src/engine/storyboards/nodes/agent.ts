import { noteFailure } from '../../util/report'
import { askAgent } from '../askAgent'
import { registerRunNode } from '../registry'

/** What the runner needs to get a model up, handed over at startup (the engine owns the host). */
export interface ModelReadyHost {
  /** The model that agent would reply with, or null when it has none it can run here. */
  modelFor: (agentId: string, wanted?: string) => string | null
  /** A remote model needs no loading. */
  isRemote: (modelId: string) => boolean
  isLoaded: (modelId: string) => boolean
  load: (modelId: string) => Promise<unknown>
}

let models: ModelReadyHost | null = null

export function setModelReadyHost(next: ModelReadyHost): void {
  models = next
}

/** True when the agent's model is up; starts loading it when the node says to. */
function modelReady(agentId: string, wanted: string | undefined, autoLoad: boolean): boolean {
  if (!models) return true
  const modelId = models.modelFor(agentId, wanted)
  if (!modelId || models.isRemote(modelId)) return true
  if (models.isLoaded(modelId)) return true
  if (autoLoad) {
    void models.load(modelId).catch((err: unknown) => noteFailure(err, 'storyboard', 'Could not spool up the model for a storyboard'))
  }
  return false
}

registerRunNode('ensure_model', {
  step(node, rt) {
    const agentId = node.data.agentId?.trim() || rt.run.chatContext.agentId || ''
    if (node.data.skipIfReady === false) return { wait: true }
    return modelReady(agentId, node.data.modelId, node.data.autoLoadModel !== false) ? { port: 'next' } : { wait: true }
  }
})

registerRunNode('agent_turn', {
  step(node, rt) {
    const agentId = node.data.agentId?.trim() || rt.run.chatContext.agentId || ''
    if (!modelReady(agentId, node.data.modelId, node.data.autoLoadModel !== false)) return { wait: true }
    askAgent(rt, node)
    return { wait: true }
  }
})
