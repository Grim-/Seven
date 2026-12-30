import { ExtensionRegistry, type RegisteredExtension } from '@shared/extensions/registry'
import type { GraphRun, NodeLookup } from '@shared/graphTypes'
import type { MapGraph } from '@shared/mapGen/nodes/graph'
import type { GraphCheckDef, GraphFix, GraphProblem } from '../../../nodeGraph/problems'
import type { MapTileFacts } from '../useMapTileFacts'

export type MapGenGraphFix = GraphFix<MapGraph>
export type MapGenGraphProblem = GraphProblem<MapGraph>

/** A check only map graphs get (checks every graph gets are in `nodeGraph/problems/checks/`). */
export interface MapGenGraphCheckDef extends RegisteredExtension {
  /**
   * Runs on every change of the graph, a node moved included, so it must be quick. `tiles` is what the finished map
   * comes to drawn in its tileset's tiles, already worked out; null until a run finishes a map.
   */
  check(graph: MapGraph, run: GraphRun | null, nodes: NodeLookup, tiles: MapTileFacts | null): MapGenGraphProblem[]
}

export const mapGenGraphCheckRegistry = new ExtensionRegistry<MapGenGraphCheckDef>('mapGenGraphChecks')

export function registerMapGenGraphCheck(def: MapGenGraphCheckDef, ownerId?: string | null): () => void {
  return mapGenGraphCheckRegistry.register(def, ownerId ?? null)
}

/** The map checks as a graph editor runs them, each given the finished map's `tiles`. */
export const checksGiven = (checks: readonly MapGenGraphCheckDef[], tiles: MapTileFacts | null): GraphCheckDef<MapGraph>[] =>
  checks.map((c) => ({ id: c.id, order: c.order, check: (graph, run, nodes) => c.check(graph, run, nodes, tiles) }))
