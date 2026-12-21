import { blankMap, evaluateGraph, MAP_GRAPH_KIND, seedNumber, type MapInputSpec, type GraphNodeIO, type GraphNodeLook, type GraphNodeResult, type MapOutputSpec } from '@shared/graphTypes'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { mapGenMaterialRegistry } from '@shared/extensions/mapGen/materials'
import { MapNodeDef, mapNodeRegistry, registerMapNode } from '@shared/extensions/mapGen/nodes'
import type { MapData } from '@shared/maps'
import { MAP_REF_CONTROL } from '../../controls'
import { mapGenHost } from '../../host'
import { cleanMapGraph, type MapGraph } from '@shared/mapGraphs'
import { PRIOR_PARAM } from '../../freeze'
import { readMapRef, writeMapRef, type MapRef } from '../../mapRef'
import { mapGraphResult } from '../result'
import { MapPort } from '../ports'

/** Reconstructs a `MapGrid` from a non-generator (painted/imported) `MapData`'s tile layers so in-place mutations work on any map. */
function mapFromLayers(data: MapData, seed: number): GraphNodeResult | null {
  const tileLayer = data.layers.find(
    (l) => l.kind === 'tiles' && l.columns > 0 && l.rows > 0 && l.tiles.length > 0
  )
  if (!tileLayer || tileLayer.kind !== 'tiles') return null
  const w = tileLayer.columns
  const h = tileLayer.rows
  const map = blankMap(w, h, seed)
  const land = new Float32Array(w * h)
  const seaCode = mapGenMaterialRegistry.get('sea_water')?.code ?? 1
  const grassCode = mapGenMaterialRegistry.get('grass')?.code ?? 4
  for (let i = 0; i < w * h; i++) {
    const gid = tileLayer.tiles[i] ?? 0
    const isLand = gid > 0
    land[i] = isLand ? 1 : 0
    map.tiles[i] = isLand ? grassCode : seaCode
  }
  map.channels.land = land
  return { out: { kind: 'map', map } }
}

/** Runs the graph a map was made from, as it stood when it was read. */
async function runFrom(io: GraphNodeIO, graph: MapGraph, name: string, key: string): Promise<GraphNodeResult> {
  const stack = io.env.stack ?? []
  if (stack.includes(key)) {
    io.issue('A map cannot be made from itself')
    return {}
  }
  const run = await evaluateGraph(graph, mapNodeRegistry, MAP_GRAPH_KIND, { width: graph.width, height: graph.height, seed: seedNumber(graph.seed), context: io.env.context, stack: [...stack, key] })
  const out = mapGraphResult(graph, run)
  if (!out) {
    io.issue(`${name}’s graph gives no Map`)
    return {}
  }
  return { out: { kind: 'map', map: out.map } }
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
  const { data, key } = await host.findMap(ref)
  if (!data) {
    io.issue(ref.kind === 'active' ? 'No one stands on a map in that World' : 'That map is gone')
    return {}
  }
  if (!data.generator) {
    const reconstructed = mapFromLayers(data, io.seed)
    if (reconstructed) return reconstructed
    io.issue(`${data.name} has no generator graph or tile layer to read`)
    return {}
  }
  return runFrom(io, data.generator, data.name, key)
}

export class GetMapNode extends MapNodeDef {
  readonly id = 'get_map'
  readonly label = 'Get Map'
  readonly group = 'Inputs & Values'
  readonly order = 5
  readonly description = 'Any map: a Blueprint, a map in a World, or the map a World is being played on. Made again from the graph it was generated with.'
  readonly inputs: readonly MapInputSpec[] = []
  readonly outputs: readonly MapOutputSpec[] = [new MapPort('out', 'Map')]
  readonly params: readonly ExtensionParamField[] = [{ kind: 'text', id: 'map', label: 'Map', control: { id: MAP_REF_CONTROL }, default: '', group: 'Source' }]
  readonly look: GraphNodeLook = { picture: 'out' }

  dependsOn(params: Record<string, unknown>): string {
    return params[PRIOR_PARAM] ? 'prior' : String(mapGenHost()?.version() ?? 0)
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
