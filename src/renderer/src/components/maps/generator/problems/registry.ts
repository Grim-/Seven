import { ExtensionRegistry, type RegisteredExtension } from '@shared/extensions/registry'
import type { GraphRun } from '@shared/graphTypes'
import type { MapGraph } from '@shared/mapGen/nodes/graph'

export interface MapGenGraphFix {
  label: string
  apply: (graph: MapGraph) => MapGraph
}

/** Something about a graph that stops it (or part of it) from working. */
export interface MapGenGraphProblem {
  /** Stable key for this problem instance. */
  key: string
  severity: 'error' | 'warning'
  message: string
  /** The node the problem is on; clicking the problem selects it. */
  nodeId?: string
  fixes?: readonly MapGenGraphFix[]
}

export interface MapGenGraphCheckDef extends RegisteredExtension {
  readonly id: string
  readonly order?: number
  check: (graph: MapGraph, run: GraphRun | null) => MapGenGraphProblem[]
}

export const mapGenGraphCheckRegistry = new ExtensionRegistry<MapGenGraphCheckDef>('mapGenGraphChecks')

export function registerMapGenGraphCheck(def: MapGenGraphCheckDef, ownerId?: string | null): () => void {
  return mapGenGraphCheckRegistry.register(def, ownerId ?? null)
}

/** Every registered check's problems, errors first. */
export function diagnoseMapGenGraph(checks: readonly MapGenGraphCheckDef[], graph: MapGraph, run: GraphRun | null): MapGenGraphProblem[] {
  const problems = [...checks].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).flatMap((c) => c.check(graph, run))
  return problems.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1))
}
