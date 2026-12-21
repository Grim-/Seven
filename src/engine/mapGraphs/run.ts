import { evaluateGraph, MAP_GRAPH_KIND, seedNumber } from '@shared/graphTypes'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import type { MapGraph } from '@shared/mapGraphs'
import { freezeReads } from '@shared/mapGen/freeze'
import { activeUse, type MapRef } from '@shared/mapGen/mapRef'
import { mapGraphLibrary } from '@shared/mapGen/nodes/library'
import { mapGraphResult, type MapGraphResult } from '@shared/mapGen/nodes/result'
import { graphResultTiles, terrainTilesetFor, writeGeneratedMap } from '@shared/mapGen/writeMap'
import { generateSubdivision } from '@shared/game/subdivision'
import { ensureDefaultMapTileset } from '../maps/defaultTileset'
import { maps } from '../maps/store'
import { worlds } from '../worlds/store'
import './host'

/** Layer names a graph's Map is written under (`Graph Ground` / `Graph Collision`), the same as the Map Editor's. */
const LABEL = 'Graph'

export interface MapGraphRun {
  graph: MapGraph
  out: MapGraphResult | null
  issues: string[]
}

/** Runs a graph from the graph library (built-in, saved, Module) with no window open. */
export async function runMapGraph(
  id: string,
  opts?: { width?: number; height?: number; seed?: string | number }
): Promise<MapGraphRun> {
  const base = mapGraphLibrary.get(id)?.graph
  if (!base) throw new Error(`There is no map graph "${id}".`)
  const graph: MapGraph = {
    ...base,
    ...(opts?.width ? { width: opts.width } : {}),
    ...(opts?.height ? { height: opts.height } : {}),
    ...(opts?.seed !== undefined ? { seed: String(opts.seed) } : {})
  }
  const run = await evaluateGraph(graph, mapNodeRegistry, MAP_GRAPH_KIND, { width: graph.width, height: graph.height, seed: seedNumber(graph.seed) })
  return { graph, out: mapGraphResult(graph, run), issues: [...run.nodes.values()].flatMap((r) => r.issues) }
}

/** Whether a reference names the same stored map as `target`. */
function sameMap(target: MapRef, ref: MapRef): boolean {
  const world = (r: MapRef) => (r.kind === 'blueprint' ? null : r.world)
  const mapOf = (r: MapRef) => (r.kind === 'active' ? (worlds.exists(r.world) ? activeUse(worlds.meta(r.world), worlds.mapUses(r.world))?.map ?? '' : '') : r.map)
  return world(target) === world(ref) && mapOf(target) === mapOf(ref)
}

/** Writes a graph's Map onto a stored map (its Graph Ground / Collision layers), keeping the graph so the map can be made again. */
export function applyMapGraph(target: MapRef, run: MapGraphRun): string {
  const out = run.out
  if (!out) throw new Error(`${run.graph.name} gives no Map.`)
  const bundled = ensureDefaultMapTileset()
  const write = (draft: Parameters<typeof writeGeneratedMap>[0]) => {
    const written = writeGeneratedMap(draft, {
      label: LABEL,
      map: out.map,
      tiles: graphResultTiles(out),
      tileset: terrainTilesetFor(draft, bundled),
      generator: freezeReads(run.graph, (ref) => sameMap(target, ref), draft.generator),
      replace: true
    }).map
    const withSpawns = !written.spawnPoints?.length
      ? {
          ...written,
          spawnPoints: [
            {
              id: 'spawn_default',
              label: 'Default Spawn',
              at: { x: Math.round(written.size.w / 2), y: Math.round(written.size.h / 2) },
              isDefault: true
            }
          ]
        }
      : written
    return {
      ...withSpawns,
      subdivision: generateSubdivision(withSpawns, withSpawns.subdivision?.parameters.spacing)
    }
  }
  if (target.kind === 'blueprint') {
    const draft = maps.get(target.map)
    if (!draft) throw new Error(`There is no map "${target.map}".`)
    return maps.save(write(draft)).name
  }
  if (!worlds.exists(target.world)) throw new Error(`There is no World "${target.world}".`)
  const uses = worlds.mapUses(target.world)
  const use = target.kind === 'world' ? uses.find((u) => u.map === target.map) : activeUse(worlds.meta(target.world), uses)
  if (!use) throw new Error(target.kind === 'active' ? 'No one stands on a map in that World.' : `That World has no map "${target.map}".`)
  return worlds.saveMapUse(target.world, { ...use, instance: write(use.instance) }).instance.name
}
