import { blankMap, evaluateGraph, grownArea, MAP_GRAPH_KIND, partOfIo, pasteMap, seedNumber, type MapInputSpec, type GraphNodeIO, type GraphNodeLook, type GraphNodeResult, type MapOutputSpec } from '@shared/graphTypes'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { MapNodeDef, mapNodeRegistry, registerMapNode } from '@shared/extensions/mapGen/nodes'
import type { MapData } from '@shared/maps'
import { madeLayerOf } from '../../storedMap'
import { MAP_REF_CONTROL } from '../../controls'
import { mapGenHost, type MapGenHost } from '../../host'
import { cleanMapGraph, type MapGraph } from '@shared/mapGraphs'
import { PRIOR_PARAM } from '../../freeze'
import { readMapRef, storedRef, writeMapRef, type MapRef } from '../../mapRef'
import { mapGraphResult } from '../result'
import { mapOutPort } from '../ports'

/**
 * The made Map a stored map keeps (painting included), the map inside it named `inside` else its only one, as it lies under
 * the part of the map this run works out: only the chunks that part reaches are read.
 */
async function keptMap(io: GraphNodeIO, host: MapGenHost, ref: MapRef, data: MapData, inside: string | undefined): Promise<GraphNodeResult | null> {
  const { layer, issue } = madeLayerOf(data, inside)
  if (issue) {
    io.issue(issue)
    return {}
  }
  if (!layer) return null
  const part = partOfIo(io)
  const window = await host.readMade(storedRef(ref), layer.id, part)
  const blank = blankMap(part.columns, part.rows, io.seed)
  return { out: { kind: 'map', map: window ? pasteMap(blank, window.made.map, window.column - part.column, window.row - part.row, () => true) : blank } }
}

/** Runs the graph a map was made from, as it stood when it was read. */
async function runFrom(io: GraphNodeIO, graph: MapGraph, name: string, key: string): Promise<GraphNodeResult> {
  const stack = io.env.stack ?? []
  if (stack.includes(key)) {
    io.issue('A map cannot be made from itself')
    return {}
  }
  // Only the part of that map lying under the part of the map this run works out is made.
  const part = partOfIo(io)
  const window = grownArea(part, 0, graph.width, graph.height)
  const blank = blankMap(part.columns, part.rows, io.seed)
  if (!window.columns || !window.rows) return { out: { kind: 'map', map: blank } }
  const run = await evaluateGraph(graph, mapNodeRegistry, MAP_GRAPH_KIND, { width: graph.width, height: graph.height, seed: seedNumber(graph.seed), context: io.env.context, stack: [...stack, key], window })
  const out = mapGraphResult(graph, run)
  if (!out) {
    io.issue(`${name}’s graph gives no Map`)
    return {}
  }
  return { out: { kind: 'map', map: pasteMap(blank, out.map, window.column - part.column, window.row - part.row, () => true) } }
}

/** Makes a stored map again from the graph it was generated with (same seed, same size). */
async function remake(io: GraphNodeIO, ref: MapRef): Promise<GraphNodeResult> {
  const prior = cleanMapGraph(io.param(PRIOR_PARAM))
  if (prior) return runFrom(io, prior, prior.name, `prior:${writeMapRef(ref)}:${io.nodeId}`)
  const host = mapGenHost()
  if (!host) {
    io.issue('Maps can’t be read here')
    return {}
  }
  const { data, key } = await host.findMap(storedRef(ref))
  if (!data) {
    io.issue(ref.kind === 'active' ? 'No one stands on a map in that World' : 'That map is gone')
    return {}
  }
  const kept = await keptMap(io, host, ref, data, ref.inside)
  if (kept) return kept
  if (!data.generator) {
    io.issue(`${data.name} was never generated, so it has no values behind its tiles to read`)
    return {}
  }
  return runFrom(io, data.generator, data.name, key)
}

export class GetMapNode extends MapNodeDef {
  readonly id = 'get_map'
  readonly label = 'Get Map'
  readonly group = 'Inputs & Values'
  readonly order = 5
  readonly description = 'Any map: a Blueprint, a map in a World, the map a World is being played on, or one map inside any of them, with every value behind its tiles as it was made and painted since.'
  readonly inputs: readonly MapInputSpec[] = []
  readonly outputs: readonly MapOutputSpec[] = [mapOutPort()]
  readonly params: readonly ExtensionParamField[] = [{ kind: 'text', id: 'map', label: 'Map', control: { id: MAP_REF_CONTROL }, default: '', group: 'Source' }]
  readonly look: GraphNodeLook = { picture: 'out' }
  /** Reads stored maps. */
  readonly needsHost = () => true

  dependsOn(params: Record<string, unknown>): string {
    return params[PRIOR_PARAM] ? 'prior' : String(mapGenHost()?.version() ?? 0)
  }

  freezeReads(params: Record<string, unknown>, readsTarget: (ref: MapRef) => boolean, prior: MapGraph | undefined): Record<string, unknown> {
    if (params[PRIOR_PARAM]) return params
    const ref = readMapRef(String(params.map ?? ''))
    return ref && prior && readsTarget(ref) ? { ...params, [PRIOR_PARAM]: prior } : params
  }

  evaluate(io: GraphNodeIO): GraphNodeResult | Promise<GraphNodeResult> {
    const raw = String(io.param('map') ?? '').trim()
    if (raw === '@active') {
      io.issue('Binds to the Active Map when run from a Logic Board or Play View')
      return {}
    }
    const ref = readMapRef(raw)
    if (ref) return remake(io, ref)
    io.issue('Pick a map')
    return {}
  }
}

registerMapNode(new GetMapNode())
