import { ExtensionRegistry, type RegisteredExtension } from '@shared/extensions/registry'
import type { GraphRun, NodeLookup, PlacedGraphDoc } from '@shared/graphTypes'

/** A one-click change that fixes a problem. */
export interface GraphFix<G extends PlacedGraphDoc = PlacedGraphDoc> {
  label: string
  apply: (graph: G) => G
}

/** Something about a graph that stops it (or part of it) from working. */
export interface GraphProblem<G extends PlacedGraphDoc = PlacedGraphDoc> {
  /** Stable key for this problem instance. */
  key: string
  severity: 'error' | 'warning'
  message: string
  /** The node the problem is on; clicking the problem selects it. */
  nodeId?: string
  fixes?: readonly GraphFix<G>[]
}

/** A check of a graph; `nodes` is where the graph's editor finds its node kinds. */
export interface GraphCheckDef<G extends PlacedGraphDoc = PlacedGraphDoc> extends RegisteredExtension {
  readonly id: string
  readonly order?: number
  check: (graph: G, run: GraphRun | null, nodes: NodeLookup) => GraphProblem<G>[]
}

/** A check every node graph editor runs: it works on any graph, so its fixes give back the graph's own type. */
export interface SharedGraphCheckDef extends RegisteredExtension {
  readonly id: string
  readonly order?: number
  check<G extends PlacedGraphDoc>(graph: G, run: GraphRun | null, nodes: NodeLookup): GraphProblem<G>[]
}

/** Checks every node graph editor runs (broken wires, loops, missing node kinds…), whatever its nodes. */
export const graphCheckRegistry = new ExtensionRegistry<SharedGraphCheckDef>('graphChecks')

export function registerGraphCheck(def: SharedGraphCheckDef, ownerId?: string | null): () => void {
  return graphCheckRegistry.register(def, ownerId ?? null)
}

/** Every check's problems, errors first. */
export function diagnoseGraph<G extends PlacedGraphDoc>(
  checks: readonly GraphCheckDef<G>[],
  graph: G,
  run: GraphRun | null,
  nodes: NodeLookup
): GraphProblem<G>[] {
  // A check that fails (an extension's) is itself listed as a problem; the other checks still run.
  const problems = [...checks]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .flatMap((c): GraphProblem<G>[] => {
      try {
        return c.check(graph, run, nodes)
      } catch (err) {
        return [{ key: `check-failed:${c.id}`, severity: 'warning', message: `The "${c.id}" check failed: ${err instanceof Error ? err.message : String(err)}` }]
      }
    })
  return problems.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1))
}
