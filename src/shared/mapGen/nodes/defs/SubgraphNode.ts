import { cutValue, evaluateGraph, GIVEN_PORT, grownArea, partOfIo, planWindows, givenInputs, graphNeedsHost, graphTakes, MAP_GRAPH_KIND, propertyInputs, type AreaInputs, type GraphNodePasses, type GridArea, type MapInputSpec, type GraphNodeIO, type GraphNodeResult, type MapOutputSpec, type GraphValue } from '@shared/graphTypes'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { MapPassesNodeDef, mapNodeRegistry, registerMapNode, type MapRefIssue } from '@shared/extensions/mapGen/nodes'
import { SUBGRAPH_KIND, SUBGRAPH_PARAM } from '@shared/mapGraphs'
import { GRAPH_CONTROL } from '../../controls'
import { graphAtSize } from '../graph'
import { graphContentKey, mapGraphLibrary } from '../library'
import { exposedOutputs, labelled } from '../subgraphPorts'

/** The setting that makes a graph's own map at the size of the map this node works on. */
const FILL_MAP = 'fillMap'

const entryOf = (params: Record<string, unknown>) => mapGraphLibrary.get(String(params[SUBGRAPH_PARAM] ?? ''))

export class SubgraphNode extends MapPassesNodeDef {
  readonly id = SUBGRAPH_KIND
  readonly label = 'Subgraph'
  readonly group = 'Inputs & Values'
  readonly order = 902
  readonly seeded = true
  readonly description =
    'Runs another map graph inside this one. Its outputs are that graph’s Map Output results plus every output exposed in it; its inputs are that graph’s properties, each starting at its default.'
  readonly inputs: readonly MapInputSpec[] = []
  readonly outputs: readonly MapOutputSpec[] = []
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'text', id: SUBGRAPH_PARAM, label: 'Graph', control: { id: GRAPH_CONTROL }, default: '', group: 'Subgraph' },
    { kind: 'boolean', id: FILL_MAP, label: 'Fill the Map', default: false, group: 'Subgraph', hint: 'A graph that makes its own map makes it at this map’s size, in place of its own Map Size.' }
  ]

  inputsFor(params: Record<string, unknown>): MapInputSpec[] {
    const entry = entryOf(params)
    return entry ? [...givenInputs(graphTakes(entry.graph, mapNodeRegistry)), ...propertyInputs(entry.graph).map((spec) => ({ ...spec, ownSize: true }))] : []
  }

  outputsFor(params: Record<string, unknown>): MapOutputSpec[] {
    const entry = entryOf(params)
    return entry ? labelled(exposedOutputs(entry.graph)) : []
  }

  /** A saved graph is only in the window's store; a built-in one needs the host when its own nodes do. */
  needsHost(params: Record<string, unknown>): boolean {
    const id = String(params[SUBGRAPH_PARAM] ?? '')
    if (!id) return false
    const entry = mapGraphLibrary.get(id)
    return !id.startsWith('builtin:') || (entry ? graphNeedsHost(entry.graph, mapNodeRegistry) : false)
  }

  /** A graph that makes its own map at its own size is a thing of its own, worked out whole; one filling the map lies over it. */
  placed(params: Record<string, unknown>): boolean {
    const entry = entryOf(params)
    return !entry || params[FILL_MAP] === true || graphTakes(entry.graph, mapNodeRegistry) !== null
  }

  dependsOn(params: Record<string, unknown>): string {
    const entry = entryOf(params)
    return entry ? graphContentKey(entry.graph) : ''
  }

  summarize(params: Record<string, unknown>): string {
    return entryOf(params)?.label ?? 'Pick a graph'
  }

  validateRefs(nodeId: string, params: Record<string, unknown>): MapRefIssue[] {
    const subId = String(params[SUBGRAPH_PARAM] ?? '').trim()
    if (subId && !mapGraphLibrary.get(subId)) {
      return [{ key: `ref:subgraph:${nodeId}`, nodeId, severity: 'warning', kind: 'subgraph', ref: subId, message: `Subgraph "${subId}" is not installed in this vault.` }]
    }
    return []
  }

  /**
   * It runs the graph over the part of the map this node works out; a graph that changes the map it is given reads that
   * map an area at a time, as far past the part as its own nodes need (through the graph before this node).
   */
  readonly passes: GraphNodePasses<GraphNodeIO, null> = {
    gather: async () => null,
    give: (io, _gathered, read) => this.run(io, read)
  }

  private async run(io: GraphNodeIO, read: AreaInputs): Promise<GraphNodeResult> {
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
    for (const spec of propertyInputs(entry.graph)) {
      const v = io.input(spec.id)
      if (v) inputs[spec.id] = v
    }
    const takes = graphTakes(entry.graph, mapNodeRegistry)
    if (takes && !io.input(GIVEN_PORT)) return {}
    const givenReader = takes
      ? {
          key: io.nodeId,
          read: async (area: GridArea): Promise<GraphValue> => {
            const value = (await read(area)).input(GIVEN_PORT)
            if (!value) throw new Error(`${entry.label} was given nothing over cells ${area.column},${area.row}.`)
            return value
          }
        }
      : undefined
    // A graph laid over this map works out the part this node does; one making a map of its own size is worked out whole.
    const fills = !takes && io.param(FILL_MAP) === true
    const graph = fills ? graphAtSize(entry.graph, io.extent) : entry.graph
    const window = takes || fills ? partOfIo(io) : undefined
    const run = await evaluateGraph(graph, mapNodeRegistry, MAP_GRAPH_KIND, {
      width: io.extent.width,
      height: io.extent.height,
      seed: io.seed,
      inputs,
      ...(givenReader ? { givenReader } : {}),
      ...(window ? { window } : {}),
      context: io.env.context,
      stack: [...stack, id]
    })
    const inner = window ? planWindows(entry.graph, mapNodeRegistry) : null
    const placedOver = (nodeId: string, v: GraphValue): GraphValue =>
      inner && window && !inner.apart.has(nodeId) && !run.nodes.get(nodeId)?.own ? cutValue(v, grownArea(window, inner.margins.get(nodeId) ?? 0, io.extent.width, io.extent.height), window) : v
    const issues = [...run.nodes.values()].flatMap((r) => r.issues)
    if (issues.length) io.issue(`${entry.label}: ${issues[0]}${issues.length > 1 ? ` (+${issues.length - 1})` : ''}`)
    const outputs: Partial<Record<string, GraphValue>> = {}
    for (const { node, port, spec } of exposedOutputs(entry.graph)) {
      const v = run.nodes.get(node.id)?.outputs[port]
      if (v) outputs[spec.id] = placedOver(node.id, v)
    }
    return outputs
  }
}

registerMapNode(new SubgraphNode())
