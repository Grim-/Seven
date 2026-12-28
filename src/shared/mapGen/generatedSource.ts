import { mapNodeRegistry } from '../extensions/mapGen/nodes'
import { cropMap, cutComp, evaluateGraph, grownArea, isGrid, keepsMap, MAP_GRAPH_KIND, transformedArea, transformedSize, transformMapPart, wholeArea, type MapTransform, type GatheredCache, type GraphProgress, type GraphRun, type GraphRunCache, type GridArea, type MapGraphEnv } from '../graphTypes'
import type { MapGraph } from '../mapGraphs'
import { countOn, type WorkHandle } from '../work'
import { mapGraphResult, type MapGraphResult } from './nodes/result'

/** Part of a generator's result: the result over an area, and where that area's top-left cell lies in the whole result. */
export interface GeneratedPart {
  column: number
  row: number
  /** The result over that area: its Map (and Landmarks) that area's size, its shapes placed in it. */
  result: MapGraphResult
}

/**
 * A generator's result as a bake reads it: its size and what Map Output says, and the result an area at a time (the
 * graph run over that area alone). Nothing the size of the whole result is ever made from it.
 */
export interface GeneratedSource {
  readonly width: number
  readonly height: number
  /** Material id → Wang terrain picked on Map Output. */
  readonly terrains: Record<string, string>
  /** Map Output's go-between switch. */
  readonly goBetween: boolean
  /** Map Output's layer name. */
  readonly name: string
  /** The result over `area` (cells of it, kept to it). */
  over(area: GridArea): Promise<GeneratedPart>
}

/** The whole grid size a run's starting node gave (`GraphNodeSpec.extent`); null when it gave none. */
export function runExtent(run: GraphRun): { width: number; height: number } | null {
  for (const node of run.nodes.values()) if (node.extent) return node.extent
  return null
}

/** What a graph run as a generated source needs besides the graph: what its env carries (the map it changes read by area, if it changes one), and what it keeps across the areas run. */
export interface GraphSourceOptions {
  env: Omit<MapGraphEnv, 'width' | 'height' | 'window' | 'given' | 'plan' | 'part'>
  /** Kept across the areas run, so a node is not worked out again for the same part. */
  cache: GraphRunCache
  /** What nodes reading all of the map gathered, kept across the areas run so it is worked out once. */
  gathered: GatheredCache
  /** Where the first run (over one cell, which works out what all of the map gathers) reports its nodes. */
  work?: WorkHandle | null
}

/**
 * A graph as a generated source: each area is the graph run over that area alone (`MapGraphEnv.window`), every run
 * sharing one cache and what nodes reading all of the map gathered. Its size and Map Output's settings come from a run
 * over one cell, and `issues` are what went wrong on its nodes there; `source` is null when the graph gives no Map.
 */
export async function graphSource(graph: MapGraph, options: GraphSourceOptions): Promise<{ source: GeneratedSource | null; issues: string[] }> {
  const runOver = (window: GridArea, width: number, height: number, progress?: GraphProgress): Promise<GraphRun> =>
    evaluateGraph(graph, mapNodeRegistry, MAP_GRAPH_KIND, { ...options.env, width, height, window }, options.cache, options.gathered, undefined, progress)
  const work = options.work ?? null
  const probe = await runOver({ column: 0, row: 0, columns: 1, rows: 1 }, graph.width, graph.height, work ? countOn(work) : undefined)
  const size = runExtent(probe) ?? { width: graph.width, height: graph.height }
  const first = mapGraphResult(graph, probe)
  const issues = [...probe.nodes.values()].flatMap((r) => r.issues)
  if (!first) return { source: null, issues }
  // A map with a Size of its own is made whole by any run: that is the result, at that size.
  if (first.own) return { source: resultSource(first), issues }
  const source: GeneratedSource = {
    width: size.width,
    height: size.height,
    terrains: first.terrains,
    goBetween: first.goBetween,
    name: first.name,
    async over(area) {
      const window = grownArea(area, 0, size.width, size.height)
      const run = await runOver(window, size.width, size.height)
      const result = mapGraphResult(graph, run)
      if (!result) throw new Error(`${graph.name} gives no Map over cells ${window.column},${window.row}${issuesOf(run)}`)
      return { column: window.column, row: window.row, result }
    }
  }
  return { source, issues }
}

const issuesOf = (run: GraphRun): string => {
  const issues = [...run.nodes.values()].flatMap((r) => r.issues)
  return issues.length ? `: ${issues[0]}` : '.'
}

/**
 * A source turned, mirrored and scaled as `t` says (a stamp): each area reads only the part of `source` it shows. Its
 * Landmarks are left out, as a stamp adds none.
 */
export function transformedSource(source: GeneratedSource, t: MapTransform): GeneratedSource {
  if (keepsMap(t)) return source
  const { width, height } = transformedSize(source.width, source.height, t)
  return {
    width,
    height,
    terrains: source.terrains,
    goBetween: source.goBetween,
    name: source.name,
    async over(area) {
      const at = grownArea(area, 0, width, height)
      const part = await source.over(transformedArea(source.width, source.height, t, at))
      const map = transformMapPart(part.result.map, part, source.width, source.height, t, at)
      return { column: at.column, row: at.row, result: { ...part.result, map, anchors: null } }
    }
  }
}

/** A result already made whole (a preview, a result sent from a window) as a generated source: each area cut from it. */
export function resultSource(result: MapGraphResult): GeneratedSource {
  const { width, height } = result.map
  const whole = wholeArea(width, height)
  return {
    width,
    height,
    terrains: result.terrains,
    goBetween: result.goBetween,
    name: result.name,
    async over(area) {
      const at = grownArea(area, 0, width, height)
      const anchors = result.anchors ? cutComp(result.anchors, whole, at) : null
      return {
        column: at.column,
        row: at.row,
        result: { ...result, map: cropMap(result.map, at.column, at.row, at.columns, at.rows), anchors: anchors && isGrid(anchors) ? anchors : null }
      }
    }
  }
}
