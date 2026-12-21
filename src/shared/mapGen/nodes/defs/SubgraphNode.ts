import { evaluateGraph, MAP_GRAPH_KIND, type MapInputSpec, type GraphNodeIO, type GraphNodeResult, type MapOutputSpec, type GraphValue } from '@shared/graphTypes'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { MapNodeDef, mapNodeRegistry, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { SUBGRAPH_KIND, SUBGRAPH_PARAM } from '@shared/mapGraphs'
import { GRAPH_CONTROL } from '../../controls'
import { graphContentKey, mapGraphLibrary } from '../library'
import { exposedInputs, exposedOutputs, labelled } from '../subgraphPorts'

const entryOf = (params: Record<string, unknown>) => mapGraphLibrary.get(String(params[SUBGRAPH_PARAM] ?? ''))

export class SubgraphNode extends MapNodeDef {
  readonly id = SUBGRAPH_KIND
  readonly label = 'Subgraph'
  readonly group = 'Inputs & Values'
  readonly order = 902
  readonly seeded = true
  readonly description =
    'Runs another map graph inside this one. Its outputs are that graph’s Map Output results plus every output exposed in it; its inputs are every input exposed in it, each starting at the value it has there.'
  readonly inputs: readonly MapInputSpec[] = []
  readonly outputs: readonly MapOutputSpec[] = []
  readonly params: readonly ExtensionParamField[] = [{ kind: 'text', id: SUBGRAPH_PARAM, label: 'Graph', control: { id: GRAPH_CONTROL }, default: '', group: 'Subgraph' }]

  inputsFor(params: Record<string, unknown>): MapInputSpec[] {
    const entry = entryOf(params)
    return entry ? labelled(exposedInputs(entry.graph)) : []
  }

  outputsFor(params: Record<string, unknown>): MapOutputSpec[] {
    const entry = entryOf(params)
    return entry ? labelled(exposedOutputs(entry.graph)) : []
  }

  dependsOn(params: Record<string, unknown>): string {
    const entry = entryOf(params)
    return entry ? graphContentKey(entry.graph) : ''
  }

  summarize(params: Record<string, unknown>): string {
    return entryOf(params)?.label ?? 'Pick a graph'
  }

  async evaluate(io: GraphNodeIO): Promise<GraphNodeResult> {
    const id = String(io.param(SUBGRAPH_PARAM) ?? '')
    const entry = mapGraphLibrary.get(id)
    if (!entry) {
      io.issue(id ? 'That graph is gone' : 'Pick a graph')
      return {}
    }
    const stack = io.env.stack ?? []
    if (stack.includes(id)) {
      io.issue('A graph cannot run inside itself')
      return {}
    }
    const inputs: Record<string, GraphValue> = {}
    for (const { spec } of exposedInputs(entry.graph)) {
      const v = io.input(spec.id)
      if (v) inputs[spec.id] = v
    }
    const run = await evaluateGraph(entry.graph, mapNodeRegistry, MAP_GRAPH_KIND, { width: io.width, height: io.height, seed: io.seed, inputs, context: io.env.context, stack: [...stack, id] })
    const inner = [...run.nodes.values()].flatMap((r) => r.issues)
    if (inner.length) io.issue(`${entry.label}: ${inner[0]}${inner.length > 1 ? ` (+${inner.length - 1})` : ''}`)
    const outputs: Partial<Record<string, GraphValue>> = {}
    for (const { node, port, spec } of exposedOutputs(entry.graph)) {
      const v = run.nodes.get(node.id)?.outputs[port]
      if (v) outputs[spec.id] = v
    }
    return outputs
  }
}

registerMapNode(new SubgraphNode())
