import type { MapGraph } from '../mapGraphs'
import type { WorkSpec } from '../work'

/** How a run of `graph` is reported, in the engine or the window: in nodes, on the map `subject` when it is for one. */
export function generatingWork(graph: MapGraph, subject?: string): WorkSpec {
  return { label: `Generating ${graph.name || 'the map'}`, area: 'maps', unit: 'nodes', ...(subject ? { subject } : {}) }
}
