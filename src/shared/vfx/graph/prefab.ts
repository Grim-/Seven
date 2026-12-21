import { vfxNodeRegistry } from '../../extensions/vfx/nodes'
import { evaluateGraph, nodeInputs, nodeOutputs, type GraphEdgeDoc, type GraphRun, type GraphRunCache } from '../../graphTypes'
import type { VfxGraph, VfxGraphNode } from '../../vfxGraphs'
import { isVfxPrefabLooping, type VfxEventEdge, type VfxLayerDef, type VfxPrefab } from '../types'
import { CONFIG_OUTPUT, VfxConfigNode } from '../nodes/configNode'
import { VFX_ROOT_NODE_ID } from '../nodes/defs/VfxRootNode'
import { VFX_GRAPH_KIND } from './kind'

/** The node id of a VFX graph's permanent Root node. */
export const PREFAB_NODE_ID = VFX_ROOT_NODE_ID

const LEGACY_EVENT_MAP: Record<string, string> = {
  onSpawn: 'start',
  onTravel: 'travel',
  onImpact: 'impact',
  onEnd: 'stop'
}

/** Collects every event wire (trigger-typed output -> trigger-typed input) in the graph. */
function compileEventEdges(graph: VfxGraph): VfxEventEdge[] {
  const nodesById = new Map(graph.nodes.map((n) => [n.id, n]))
  const out: VfxEventEdge[] = []
  for (const edge of graph.edges) {
    if (!edge.fromPort || !edge.toPort) continue
    const fromNode = nodesById.get(edge.fromNodeId)
    const toNode = nodesById.get(edge.toNodeId)
    if (!fromNode || !toNode) continue
    const fromDef = vfxNodeRegistry.get(fromNode.kind)
    const toDef = vfxNodeRegistry.get(toNode.kind)
    if (!fromDef || !toDef) continue
    const fromSpec = nodeOutputs(fromDef, fromNode.params).find((p) => p.id === edge.fromPort)
    const toSpec = nodeInputs(toDef, toNode.params).find((p) => p.id === edge.toPort)
    if (fromSpec?.type.type === 'trigger' && toSpec?.type.type === 'trigger') {
      out.push({
        fromNodeId: edge.fromNodeId,
        fromPort: edge.fromPort,
        toNodeId: edge.toNodeId,
        toPort: edge.toPort
      })
    }
  }
  return out
}

/** The prefab `VfxEngine` plays, from a VFX graph's run: each node adds its part, in the graph's node order. */
export function vfxPrefabOf(graph: VfxGraph, run: GraphRun): VfxPrefab {
  const rootNode = graph.nodes.find((n) => vfxNodeRegistry.get(n.kind)?.isEntry)
  const rootId = rootNode?.id ?? VFX_ROOT_NODE_ID

  const prefab: VfxPrefab = {
    id: graph.id,
    name: graph.name,
    category: graph.category ?? 'spell',
    space: graph.space ?? 'world',
    looping: false,
    durationMs: 0,
    ...(graph.warmupMs && graph.warmupMs > 0 ? { warmupMs: graph.warmupMs } : {}),
    ...(graph.builtin ? { builtin: true } : {}),
    ...(graph.atmosphere ? { atmosphere: true } : {}),
    layers: [],
    eventGraph: {
      rootId,
      events: [],
      flowNodes: [],
      edges: compileEventEdges(graph)
    },
    updatedAt: graph.updatedAt
  }

  for (const node of graph.nodes) {
    const out = run.nodes.get(node.id)?.outputs[CONFIG_OUTPUT]
    if (out?.kind !== 'config') continue
    try {
      vfxNodeRegistry.get(node.kind)?.addTo?.(prefab, out.config)
    } catch (err) {
      run.nodes.get(node.id)?.issues.push(`Left out: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  // Promote any layer-attached motion to prefab.motion if projectile space has no top-level motion yet
  if (!prefab.motion) {
    const layerMotion = prefab.layers.find((l) => l.motion)?.motion
    if (layerMotion) prefab.motion = layerMotion
  }

  if (prefab.eventGraph) {
    prefab.eventGraph.events = [...(prefab.events ?? [])]
  }
  prefab.looping = isVfxPrefabLooping(prefab)
  return prefab
}

/** Runs a VFX graph: the prefab it gives, and its run (each node's outputs and problems). */
export async function runVfxGraph(graph: VfxGraph, cache?: GraphRunCache): Promise<{ prefab: VfxPrefab; run: GraphRun }> {
  const run = await evaluateGraph(graph, vfxNodeRegistry, VFX_GRAPH_KIND, { seed: 0 }, cache)
  return { prefab: vfxPrefabOf(graph, run), run }
}

const configNode = (kind: string): VfxConfigNode => {
  const def = vfxNodeRegistry.get(kind)
  if (!(def instanceof VfxConfigNode)) throw new Error(`No VFX node for "${kind}"`)
  return def
}

/** Canvas columns: root, behaviors, layers, sub-emitters. */
const COLUMN = { root: 60, behavior: 380, layer: 740, sub: 1120 } as const
const ROW = 240

/** A layer left unwired in the old studio (`detached`): turned off and unwired. */
function detachedLayer({ detached: _d, triggerEvent: _t, afterLayerId: _a, ...layer }: VfxLayerDef): VfxLayerDef {
  return { ...layer, enabled: false }
}

export function upgradedPrefab(prefab: VfxPrefab): VfxPrefab {
  const { subEmitters, ...rest } = prefab
  const subs = (subEmitters ?? []).filter((s) => !s.detached)
  return {
    ...rest,
    layers: prefab.layers.map((l) => (l.detached ? detachedLayer(l) : l)),
    ...(subs.length ? { subEmitters: subs } : {})
  }
}

/**
 * Converts a legacy `VfxPrefab` into an event-driven `VfxGraph` with a permanent `vfx_root` node.
 */
export function vfxGraphOf(prefab: VfxPrefab): VfxGraph {
  const nodes: VfxGraphNode[] = []
  const edges: GraphEdgeDoc[] = []
  const rows: Record<keyof typeof COLUMN, number> = { root: 0, behavior: 0, layer: 0, sub: 0 }
  const wire = (fromNodeId: string, fromPort: string, toNodeId: string, toPort: string) =>
    edges.push({ id: `e${edges.length + 1}`, fromNodeId, fromPort, toNodeId, toPort })
  const add = (column: keyof typeof COLUMN, id: string, kind: string, source: Record<string, unknown>) => {
    const node: VfxGraphNode = { id, kind, x: COLUMN[column], y: 80 + rows[column]++ * ROW, params: configNode(kind).paramsOf(source) }
    nodes.push(node)
    return node
  }

  const customEvents = (prefab.events ?? []).filter((e) => !(e in LEGACY_EVENT_MAP))
  add('root', VFX_ROOT_NODE_ID, 'vfx_root', customEvents.length ? { events: customEvents.join(', ') } : {})

  const wireStart = (toNodeId: string, event: string, layerId?: string) => {
    if (layerId) {
      wire(layerId, event, toNodeId, 'start')
    } else {
      const mapped = LEGACY_EVENT_MAP[event] ?? event
      wire(VFX_ROOT_NODE_ID, mapped, toNodeId, 'start')
    }
  }

  // Optional prefab-level motion converted into a composable motion node
  let motionNodeId: string | null = null
  if (prefab.motion?.kind) {
    const mKind = `motion:${prefab.motion.kind}`
    if (vfxNodeRegistry.get(mKind)) {
      motionNodeId = 'motion_driver'
      add('behavior', motionNodeId, mKind, prefab.motion as unknown as Record<string, unknown>)
    }
  }

  for (const source of prefab.layers) {
    const layer: VfxLayerDef = {
      ...(source.detached ? detachedLayer(source) : source),
      playMode: source.playMode ?? (prefab.looping ? 'looping' : 'one_shot'),
      ...(source.durationMs === undefined && !prefab.looping && prefab.durationMs > 0 ? { durationMs: prefab.durationMs } : {})
    }
    // Fold legacy behavior configs directly into the layer's typed Vector2/Float/Bool physics fields
    for (const b of layer.behaviors ?? []) {
      const p = b.params
      if (b.kind === 'gravity') layer.gravity = Array.isArray(p.force) ? [Number(p.force[0] ?? 0), Number(p.force[1] ?? 180)] : [Number(p.gx ?? 0), Number(p.gy ?? 180)]
      else if (b.kind === 'drag') layer.drag = Math.max(0, Math.min(0.99, 1 - Number(p.drag ?? 0.94)))
      else if (b.kind === 'wind_sway' || b.kind === 'wind_field') layer.wind = [Number(p.amplitude ?? p.strength ?? 24), 0]
      else if (b.kind === 'turbulence') layer.turbulence = Array.isArray(p.strength) ? [Number(p.strength[0] ?? 65), Number(p.strength[1] ?? 65)] : [Number(p.strength ?? 65), Number(p.strength ?? 65)]
      else if (b.kind === 'spin') layer.spinDeg = Number(p.speedDeg ?? 90)
      else if (b.kind === 'align_velocity') layer.alignToVelocity = true
      else if (b.kind === 'vortex_attractor') {
        layer.vortex = [Number(p.pull ?? 260), Number(p.swirl ?? 220)]
        if (typeof p.radius === 'number') layer.vortexRadius = p.radius
        if (typeof p.killRadius === 'number') layer.vortexKillRadius = p.killRadius
      }
    }
    delete layer.behaviors
    add('layer', layer.id, layer.kind, layer as unknown as Record<string, unknown>)
    if (motionNodeId) wire(motionNodeId, 'motion', layer.id, 'motion')
    if (layer.afterLayerId) wireStart(layer.id, 'onEnd', layer.afterLayerId)
    else if (layer.triggerEvent) wireStart(layer.id, layer.triggerEvent)
    else if (!source.detached) wireStart(layer.id, 'onSpawn')
  }

  for (const sub of prefab.subEmitters ?? []) {
    add('sub', sub.id, 'vfx_sub_emitter', sub as unknown as Record<string, unknown>)
    if (!sub.detached) wireStart(sub.id, sub.event, sub.sourceLayerId)
  }

  return {
    id: prefab.id,
    name: prefab.name,
    category: prefab.category,
    space: prefab.space,
    ...(prefab.warmupMs && prefab.warmupMs > 0 ? { warmupMs: prefab.warmupMs } : {}),
    ...(prefab.atmosphere ? { atmosphere: true } : {}),
    nodes,
    edges,
    updatedAt: prefab.updatedAt
  }
}
